import "server-only";

/** Which branches of one business a question covers (feature 01). The only way a service learns a business id. */
export type Scope = { businessId: string; branchIds: string[]; label: string };
