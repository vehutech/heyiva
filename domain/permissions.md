# Permissions and scope

Every request is answered for **one person, in one business, in the branches that person works in**, with only the
permissions of their role. This is enforced in the server, in the tool layer and in the services, never by the
prompt. A prompt is not a security boundary.

## Roles

| Permission | Lets the person… | owner | manager | sales |
|---|---|---|---|---|
| `reports.sales` | see sales summaries | ✓ | ✓ | ✓ |
| `reports.stock` | see stock levels | ✓ | ✓ | ✓ |
| `reports.customers` | see what customers owe | ✓ | ✓ | ✓ |
| `reports.profit` | see profit and loss | ✓ | ✓ |  |
| `reports.money` | see money held and what is owed to suppliers | ✓ | ✓ |  |
| `reports.expenses` | see expenses and compare them | ✓ | ✓ |  |
| `drafts.stock_in` | prepare and confirm a stock-in draft | ✓ | ✓ |  |

## Branches

- A person may see only the branches in their `branchIds`. The owner's are all the business's branches.
- "All branches" means all of the person's branches, and is offered only when they have more than one.
- The person's **working branch** (chosen in the header) is the default for every question. A question may name
  another branch of theirs, or "all".
- A branch is named by its name ("Ikeja") or "all". Names are matched case-insensitively, within the person's own
  business only.

## The three checks, in order, on every tool call

1. **Business.** The business comes from the signed-in session, never from the model, the question or a parameter.
   Every service takes the session's business id and reads only that business's facts.
2. **Branch.** The requested branch must be one of the person's branches.
3. **Permission.** The person's role must have the tool's permission.

The same checks run again when a draft is confirmed: the person confirming must still have `drafts.stock_in` and
the branch.

## Refusals: the exact words

A refused tool call returns `{ "refusal": "<text>" }` to the model, which tells the person in plain words. The texts
are fixed so tests can assert them exactly. `<branch>` is the requested name as written; `<Report>` is the report's
name from the table in `specs/features/03-business-tools.md`; `<business>` is the person's business name.

| Case | Text |
|---|---|
| Branch not theirs, or not in their business | `You can only see <your branches>. <branch> is not one of them.` where `<your branches>` is their branch names joined with "and" ("Ikeja", or "Ikeja and Lekki") |
| No permission | `You do not have permission to see the <Report>. Ask the owner to give you access.` |
| No permission to prepare or confirm a draft | `You do not have permission to add stock. Ask the owner or a manager.` |
| Another business named (handled by the model from the system prompt; no tool can reach another business) | `I can only see your own business, <business>.` |

## Single-branch wording

When a business has only one branch, screens and answers never say "branch": they name the business. Adaeze Stores
has two branches, so its answers name branches. Bola Stores has one, so its answers say "Bola Stores".
