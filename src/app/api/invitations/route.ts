import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const questionId = String(body.questionId ?? "");
  const expertIds: string[] = Array.isArray(body.expertIds) ? body.expertIds : [];
  if (!questionId || expertIds.length === 0) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }

  const invitations = [];
  for (const expertId of expertIds) {
    try {
      const inv = await prisma.invitation.upsert({
        where: {
          questionId_expertId: { questionId, expertId },
        },
        update: {},
        create: { questionId, expertId },
      });
      invitations.push(inv);
    } catch (e) {
      console.warn("invite skip", e);
    }
  }
  return NextResponse.json({ invitations });
}
