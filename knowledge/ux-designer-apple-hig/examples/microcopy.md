# Example: microcopy (Wren)

| Situation | ✅ Write | ❌ Avoid |
|---|---|---|
| Address not found | We couldn't find that address. Check the spelling or enter it manually. | Error 404: no results |
| Approximate match | We found the street but not the house number. Check it, or continue with this street. | Low place_rank |
| Non-US address | CleanQuote covers US addresses only for now. *(No price or range shown.)* | Invalid location · showing a price with a warning |
| Offline | You're offline. Your estimate still works; enter the address manually. | Network request failed |
| Rate limited | Just a moment, then try again. | 429 Too Many Requests |
| Estimate header | Your estimate: $382–$486 | Price: 434.00 |
| Guidance | Based on what you told us. Final price confirmed after a quick walkthrough. Valid for 14 days. | This is a binding quote. |
| Console approve | Approve and deploy: this commits to main and updates the live app. | OK |

Rules: plain words, sentence case, verbs on buttons, one term per concept ("estimate", "add-ons", "cleaning type"), say what to do next.
