# Hey Iva: product specification

> Don't just manage your business. Talk to it.

## Problem

A shop owner in Lagos wants to know simple things about the business: how much did we sell today, who owes us,
what is running low, how much money do we have. Today the answers sit across several reports and screens. Owners
and staff are busy, often on a phone, and many think and speak in Nigerian Pidgin as easily as in English.

## What Hey Iva is

Hey Iva is the conversational layer of ivahi, the platform that keeps a business's sales, stock, staff and books.
Hey Iva is **voice first**. A person presses the mic and asks in plain words; Iva answers out loud in a warm,
natural voice, and the same answer appears on screen with where each figure came from. Typing is always there as
well. Iva answers from the business's own records, exactly, and never changes anything unless the person confirms.

This repository builds Hey Iva as a standalone web app modelling a real ivahi deployment: an agentic, voice-first
layer over a business's books kept in a Postgres database (Neon), deployed on Vercel. The business in it is
synthetic (`domain/seed.md`), loaded into the database from `data/seed.json`. It does not connect to ivahi itself.

## Users

| Who | What they ask | What they may see |
|---|---|---|
| **Owner** (Adaeze) | "How much did we make this month?", "Which branch is doing better?", "Who owes us?" | everything, every branch |
| **Manager** (Tunde, Lekki) | "What is low?", "How much did Lekki sell today?" | their branch, full reports |
| **Sales staff** (Chiamaka, Ikeja) | "How many cartons of milk do we have?", "How much have we sold today?" | their branch: sales, stock, customers |

## The two promises

1. **Iva never invents a number.** Every figure comes from a service that implements `domain/accounting.md`, quoted
   exactly. Where no service gives a figure (a percentage, a forecast), Iva says it cannot work that out.
2. **Iva never changes the books on its own.** Anything that would change a record is a **draft** the person sees
   and confirms. Until then nothing has happened.

And underneath both: **your books, only yours.** No path reads another business's data.

## Requirements: Milestone 1 (the live build)

1. **Sign in and scope.** Pick a demo user; the business and branches come from the session. A "Working in" choice
   (a branch, or All branches when the person has several) is the default for every question.
2. **Conversation, by voice first.** Press the mic, speak, see the words, and hear Iva answer in a warm voice
   while the answer streams on screen (`specs/features/05-voice-and-orb.md`). Typing works the same way. A list of
   example questions, and the orb showing Iva's state.
3. **Answers from business tools:** sales, profit and loss, money held, customer balances, stock levels, expenses and
   an expense comparison (`specs/features/03-business-tools.md`).
4. **Source-aware answers.** Every answer says which branch and period it covers and ends with the reports used;
   the UI shows them as chips.
5. **Refusals and ambiguity.** Other businesses, other branches and missing permissions are refused in fixed words.
   "How much did we make?" gets a clarifying question.
6. **Errors in plain words.** No key, rate limits, network failures, tool errors, a blocked microphone and a voice
   that cannot be reached each have a sentence that says what happened and what to do. When Iva's voice fails, the
   answer is still on screen.
7. **Automated verification.** Service tests to the kobo against `specs/expected-answers.json`; tool-layer tests
   for every refusal; a conversation test with a scripted model; a browser test of the main flow.

## Requirements: Milestone 2 (after milestone 1 is accepted)

8. **Drafts with Confirm:** "Add 20 cartons of milk to Ikeja stock" prepares a stock-in draft; Confirm records it
   (`specs/features/04-drafts-and-confirm.md`). Iva says out loud that nothing is recorded until Confirm.

## Out of scope

Real ivahi data or accounts; passwords and real authentication; editing or deleting records; payments; anything
not in the seed (VAT, payroll, journals); forecasting; languages other than English and Pidgin; mobile apps; a wake
word or always-listening mic (the person presses the mic every time).

## Success

Someone asks the questions in `specs/acceptance.md`, in order, and each answer matches the expected figures
exactly; the boundary and ambiguity cases behave as written; the tests pass; the app is deployed and works at its
public address.
