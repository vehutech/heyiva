import { redirect } from "next/navigation";
import { IvaScreen } from "@/components/IvaScreen";
import { demoToday, longDay } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/people";
import { currentPerson } from "@/server/current";
import { isScripted } from "@/server/iva/model";
import { workingInChoices } from "@/server/scope";
import { defaultWorkingIn } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  return (
    <IvaScreen
      userId={person.userId}
      person={{ name: person.name, roleLabel: ROLE_LABELS[person.role], businessName: person.businessName }}
      today={longDay(demoToday())}
      scripted={isScripted()}
      choices={workingInChoices(person)}
      defaultWorkingIn={defaultWorkingIn(person)}
      businessBranchCount={person.businessBranchCount}
    />
  );
}
