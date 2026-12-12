import { redirect } from "next/navigation";
import { ROLE_LABELS, joinAnd } from "@/lib/people";
import { currentPerson } from "@/server/current";
import { directory } from "@/server/data/store";
import { SignInList } from "./SignInList";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  if (await currentPerson()) redirect("/");
  const { businesses, branches, users } = await directory();
  const people = users.map((u) => ({
    id: u.id,
    name: u.name,
    business: businesses.find((b) => b.id === u.businessId)!.name,
    role: ROLE_LABELS[u.role],
    places: joinAnd(branches.filter((b) => u.branchIds.includes(b.id)).map((b) => b.name)),
  }));
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-4">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display">Who is using Iva?</h1>
        <p className="text-secondary text-small">Demo sign-in. Every business and figure here is made up.</p>
      </div>
      <SignInList people={people} />
    </main>
  );
}
