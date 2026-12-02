import { redirect } from "next/navigation";
import { headers,cookies } from "next/headers";
import { tenancyEnabled } from "@/lib/college-context.js";
import { collegeEntryHeader,collegeEntryCookie,collegeLandingPath } from "@/lib/college-routing.js";
import {tokenClaims} from '@/lib/session-token.js';
export const dynamic = "force-dynamic";
export default async function Home() {
  if(!tenancyEnabled())redirect('/gamer/dashboard');
  const jar=await cookies();
  redirect(collegeLandingPath({hostSlug:(await headers()).get(collegeEntryHeader),
    rememberedSlug:jar.get(collegeEntryCookie)?.value,
    signedInCollege:Boolean(tokenClaims(jar.get('codewild_session')?.value||'')?.collegeId)}));
}
