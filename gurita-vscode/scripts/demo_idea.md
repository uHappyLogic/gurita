# Monthly Budgets

## Goal

Let a user of Pocket Ledger set a budget per category for a month and see in the summary how much of each budget is left.

## Open questions

### What a missed budget should do

What do you want to happen once a category goes over its budget? One sentence saying how it should reach you answers it.

Samples:

- The summary marks the category, and nothing else happens
- Adding the expense that crosses the line prints a warning

### Which categories you budget today

Which categories do you already keep to a budget, and how much is each? A short list answers it.

## Decisions to be made during delivery

The idea holds what a budget is for and how it should feel to use; how it is stored and typed is its mission's.

- **Budget storage** Where the budgets are kept beside the expenses
- **Command form** How a budget is set and changed on the command line
