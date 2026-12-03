import { NextResponse } from 'next/server';

/**
 * Digital Asset Links for the Play Store app (a Trusted Web Activity wrapping this site).
 * Android checks this file to open LearnPeak full screen without a browser bar.
 * Set ANDROID_PACKAGE_NAME and ANDROID_SHA256_FINGERPRINTS (comma separated, from Play Console
 * > App integrity > App signing) on the web server.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  const pkg = process.env.ANDROID_PACKAGE_NAME?.trim();
  const prints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!pkg || !prints.length) return NextResponse.json([]);
  return NextResponse.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints },
    },
  ]);
}
