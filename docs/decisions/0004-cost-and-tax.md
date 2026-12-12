# 0004: Fixed cost price, no VAT

**Decision.** Each product has one `unitCost` for the whole demo period; every purchase in the seed is at that cost.
Cost of goods sold = quantity sold × unitCost. There is no VAT, no discount and no price level.

**Why.** It makes profit exact without lot tracking (FIFO or average cost), which would add a day of work and a
class of disagreement without changing what the project shows.

**Consequences.** A confirmed draft uses the product's `unitCost`; the person cannot type a different cost. Questions
about VAT get "Iva does not keep VAT in this demo."
