# Inventory

- **Products belong to the business.** Every branch may stock any product, and keeps its own quantity of it.
- **Quantity is counted in the product's unit** (`bag`, `carton`, `pack`, `bottle`, `tube`). "20 cartons of milk"
  is 20 units of `Milk 1L (carton of 12)`, never 240 bottles.
- **Stock moves only through facts:** a completed sale takes it out, a return puts it back, a purchase (stock in)
  adds it, a stock adjustment corrects it. A voided sale moves nothing. Formulas: `domain/accounting.md`.
- **Reorder level** is set per product and applies at each branch. A product is **low at a branch** when that
  branch's quantity is at or below it. Across several branches, a product is low if it is low at any of them, and
  the answer says where: a shortage at one branch is never hidden by stock at another.
- **Stock value** is at cost: quantity × unitCost.
- **Stock never goes below zero.** The seed guarantees it; a confirmed draft only ever adds stock.

## Finding a product from words

People say "milk", "rice", "oil", "the 50kg rice". Match by **whole words**: lower-case the query and the product's name and category, split on anything that is not a
letter or digit, drop "the", "of", "a", "an", "some" and unit words ("carton", "cartons", "bag", "bags",
"pack", "packs", "bottle", "bottles", "tube", "tubes"), and remove one trailing "s" from every word on both sides.
A product matches when every remaining query word is one of its words. "paste" matches Tomato paste only (not
Toothpaste); "cartons of milk" matches Milk 1L (carton of 12); "rice" matches Rice 50kg; "1kg" gives two candidates
(Sugar 1kg, Detergent 1kg). If more than one product matches, the tool returns the candidates and Iva asks which one.
If none matches, it says so and lists the categories of products sharing at least one word with the query (all the
business's categories if none do). It never guesses.

## The usual supplier

A product's usual supplier at a branch is the supplier of its most recent purchase into that branch. A stock-in
draft proposes the usual supplier; the person may change it before confirming.
