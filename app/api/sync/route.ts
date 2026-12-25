import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/constants";

export async function GET() {
  const configured = Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO);
  return NextResponse.json({ configured });
}

export async function POST(request: NextRequest) {
  const sessionCookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!sessionCookie || sessionCookie !== "authenticated") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO; // format: owner/repo

  if (!token || !repo) {
    return NextResponse.json(
      { error: "Configure GitHub Actions (GITHUB_TOKEN and GITHUB_REPO) to enable manual sync." },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/sync-data.yml/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({ ref: "main" }),
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `GitHub API error (${res.status}): ${text || res.statusText}` },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Sync workflow triggered! Data will refresh in a couple of minutes.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to trigger sync workflow." },
      { status: 500 }
    );
  }
}
