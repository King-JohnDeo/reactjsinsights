## 15. AI chatbot

Implement an integrated assistant called PG360 Assistant.

The chatbot must be accessible from every authenticated page.

Provide:

- Floating assistant button.
- Chat interface.
- Conversation history.
- Suggested questions.
- Loading states.
- Error handling.
- Local-language text support.
- Future voice-input support.
- Human support escalation.

The assistant should answer questions such as:

- Who has not paid rent this month?
- Which guests have overdue payments?
- How many beds are available?
- Show available rooms on the second floor.
- How much rent did I collect this month?
- How much advance is pending?
- Who is leaving this week?
- How much should I refund a guest?
- How do I add a guest?
- Show my monthly report.
- Prepare reminders for overdue guests.

Use OpenAI API integration with secure server-side function calling.

Create authorized backend tools such as:

- getOverdueGuests
- getUnpaidGuests
- getAvailableRooms
- getMonthlyRentCollection
- getPendingDeposits
- getGuestPaymentHistory
- calculateCheckoutRefund
- getUpcomingCheckouts
- prepareRentReminders
- getMonthlyReport
- getSubscriptionDetails

Do not provide unrestricted database access to the AI.

Derive tenant identity from the authenticated session, never from AI-generated arguments.

Require explicit user confirmation before executing write operations, sending reminders, modifying financial records or changing room allocations.

Perform financial calculations using deterministic backend services.

Do not fabricate financial information.

Provide a development mock adapter when an OpenAI API key is unavailable.

Track AI usage and enforce configurable limits per subscription.


## Implemented behavior

Set PG_AI=enabled, OPENAI_MODEL and OPENAI_API_KEY server-side only after approval. The Responses API selects one allowlisted function with no arguments. Only the question leaves the server. Do not include sensitive information in questions. The service computes answers directly from the authenticated organization. It never grants database or write access. Question history is local. Admin analytics are deterministic. The mock uses keyword matching in development. Quotas count attempts, including provider failures, with 50 per month by default. See https://developers.openai.com/api/docs/guides/function-calling.
