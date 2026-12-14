import { prisma } from "./db";

export async function notifyPhotographer(params: {
  photographerId: string;
  projectId?: string;
  type:
    | "CLIENT_LOGIN"
    | "SELECTION_SUBMITTED"
    | "ZIP_READY"
    | "PROJECT_CREATED"
    | "INFO";
  title: string;
  message: string;
  emailTo?: string | null;
}): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        photographerId: params.photographerId,
        projectId: params.projectId ?? null,
        type: params.type,
        title: params.title,
        message: params.message,
      },
    });

    // Optional native Expo Push Notification delivery
    const pushTokens = await prisma.devicePushToken.findMany({
      where: {
        actorType: "PHOTOGRAPHER",
        actorId: params.photographerId,
        enabled: true,
      },
      select: { expoToken: true },
    });

    if (pushTokens.length > 0) {
      await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          pushTokens.map((t) => ({
            to: t.expoToken,
            sound: "default",
            title: params.title,
            body: params.message,
            data: { projectId: params.projectId ?? null, type: params.type },
          }))
        ),
      }).catch(() => {});
    }

    // Optional configurable email provider (Resend or generic webhook)
    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.EMAIL_FROM || "noreply@wedselect.app";
    if (resendKey && params.emailTo) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: params.emailTo,
          subject: `[WedSelect] ${params.title}`,
          text: params.message,
        }),
      }).catch(() => {});
    }
  } catch (err) {
    // Email / notification failures must never break core workflows
    console.error("Notification error:", err);
  }
}
