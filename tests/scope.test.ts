import { beforeAll, describe, expect, it } from "vitest";
import { can, otherBusinessRefusal, reportRefusal } from "@/server/permissions";
import { type Person, resolveScope, workingInChoices } from "@/server/scope";
import { personFor } from "@/server/session";

let adaeze: Person, tunde: Person, chiamaka: Person, bola: Person;
beforeAll(async () => {
  [adaeze, tunde, chiamaka, bola] = (await Promise.all(["usr_adaeze", "usr_tunde", "usr_chiamaka", "usr_bola"].map(personFor))) as Person[];
});

describe("resolveScope (feature 01)", () => {
  it("refuses branches that are not theirs, word for word", () => {
    expect(resolveScope(chiamaka, "Lekki", "Ikeja")).toEqual({ refusal: "You can only see Ikeja. Lekki is not one of them." });
    expect(resolveScope(adaeze, "Yaba", "all")).toEqual({ refusal: "You can only see Ikeja and Lekki. Yaba is not one of them." });
    expect(resolveScope(adaeze, "  Yaba ", "all")).toEqual({ refusal: "You can only see Ikeja and Lekki. Yaba is not one of them." });
  });

  it("uses the working branch when none is asked for, or an empty one", () => {
    expect(resolveScope(adaeze, undefined, "all")).toEqual({ businessId: "biz_adaeze", branchIds: ["br_ikeja", "br_lekki"], label: "All branches (Ikeja and Lekki)" });
    expect(resolveScope(adaeze, "", "Lekki")).toEqual({ businessId: "biz_adaeze", branchIds: ["br_lekki"], label: "Lekki" });
  });

  it("matches names case-insensitively and trimmed; any-case all", () => {
    expect(resolveScope(adaeze, " ikeja ", "all")).toEqual({ businessId: "biz_adaeze", branchIds: ["br_ikeja"], label: "Ikeja" });
    expect(resolveScope(adaeze, "ALL", "Ikeja")).toEqual({ businessId: "biz_adaeze", branchIds: ["br_ikeja", "br_lekki"], label: "All branches (Ikeja and Lekki)" });
  });

  it("all for a one-branch person is that branch, never All branches", () => {
    expect(resolveScope(tunde, "all", "Lekki")).toEqual({ businessId: "biz_adaeze", branchIds: ["br_lekki"], label: "Lekki" });
  });

  it("a one-branch business is labelled with its name", () => {
    expect(resolveScope(bola, undefined, "Yaba")).toEqual({ businessId: "biz_bola", branchIds: ["br_yaba"], label: "Bola Stores" });
    expect(resolveScope(bola, "all", "Yaba")).toEqual({ businessId: "biz_bola", branchIds: ["br_yaba"], label: "Bola Stores" });
  });

  it("Working in choices", () => {
    expect(workingInChoices(adaeze)).toEqual(["all", "Ikeja", "Lekki"]);
    expect(workingInChoices(tunde)).toEqual(["Lekki"]);
    expect(workingInChoices(bola)).toEqual(["Yaba"]);
  });
});

describe("permissions (domain/permissions.md)", () => {
  it.each([
    ["owner", [true, true, true, true, true, true, true]],
    ["manager", [true, true, true, true, true, true, true]],
    ["sales", [true, true, true, false, false, false, false]],
  ] as const)("%s", (role, want) => {
    const perms = ["reports.sales", "reports.stock", "reports.customers", "reports.profit", "reports.money", "reports.expenses", "drafts.stock_in"] as const;
    expect(perms.map((p) => can(role, p))).toEqual(want);
  });

  it("refusal texts", () => {
    expect(reportRefusal("Profit and loss report")).toBe("You do not have permission to see the Profit and loss report. Ask the owner to give you access.");
    expect(otherBusinessRefusal("Adaeze Stores")).toBe("I can only see your own business, Adaeze Stores.");
  });
});
