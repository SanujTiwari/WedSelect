import { NextResponse } from "next/server";

export async function GET() {
  const sha256 =
    process.env.ANDROID_APP_LINK_SHA256 ||
    "REPLACE_WITH_YOUR_PLAY_STORE_APP_SIGNING_SHA256_FINGERPRINT";

  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.wedselect.app",
          sha256_cert_fingerprints: [sha256],
        },
      },
    ],
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
