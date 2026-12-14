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
