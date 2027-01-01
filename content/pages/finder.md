---
kind: page
id: finder
title: Pick a problem
---

Choose the situation closest to yours.

:::finder
Situation: I want to switch models without a rewrite
Hit: m1 | The model seam | Own your types. Put one adapter behind them.
Hit: c1 | Claude adapter | Same seam, second provider.
Situation: My agent loops or hangs
Hit: m2 | Budgets and deadlines | Cap model calls, set one deadline, catch repeats.
Situation: The model sends junk arguments
Hit: m3 | Validate at the registry | Treat arguments as untrusted input.
Situation: The agent must not change things on its own
Hit: m3 | Approval gate | Writes become stored proposals.
Situation: It must keep running after a crash
Hit: b3 | Durable job queue | Save the job first, count the attempt.
Situation: Nothing may leave the machine
Hit: b5 | No outbound traffic | An internal network, then prove it.
Situation: Is a small local model good enough?
Hit: a8 | Measure it | Same cases, three runs, memory and seconds.
Hit: l4 | Coach it | Two rules in code, and scores before and after.
Situation: It needs to answer from documents
Hit: m4 | Full-text search | Start with keyword search.
Hit: c4 | Citations | Show the exact sentence.
Situation: It reads text strangers wrote
Hit: m5 | Assume it gets fooled | Test the invariant with an adversarial script.
Situation: I can't tell if a change helped
Hit: m5 | Evals and a gate | Separate safety from quality.
Hit: c7 | A calibrated grader | For what a pattern cannot judge.
Situation: The bill is too high
Hit: c3 | Caching and batch | Price it from the usage numbers.
Situation: Build my own loop or use the SDK?
Hit: c8 | Agent SDK | Keep the gate in your own code.
Situation: A client is on AWS, Azure or Google Cloud
Hit: w1 | Any Bedrock model | One request shape across model families.
Hit: f1 | Azure OpenAI | Keyless, through the Responses API.
Hit: g1 | Gemini | Google's own model behind the same seam.
Hit: c10 | Claude on Bedrock | Same adapter, AWS client.
Hit: c11 | Claude on Vertex AI | Same adapter, Google client.
Situation: Which database holds the queue?
Hit: d1 | Document store | Atomic claim on one document.
Hit: d2 | Key-value store | A script makes the claim.
Hit: c12 | Postgres | Row locks.
Situation: A Bedrock call comes back cut off or empty
Hit: w8 | Evaluation gates and failure diagnosis | Read the stop reason table, and see how a cut-off reply becomes an error in lesson 1.
Situation: I want to change models without redeploying
Hit: w2 | Dynamic routing and a circuit breaker | Route by task from a config document, with a fallback order.
Situation: The answers ignore my documents
Hit: w3 | Retrieval: chunks, embeddings and Knowledge Bases | Measure recall at k on a golden set before you tune anything.
Hit: l5 | Search by meaning, locally | Finds a match when no words are shared.
Situation: Block unsafe text and strip personal data
Hit: w4 | Prompts, guardrails and PII | Layer a pattern check, a guardrail and PII masking, and fail closed.
Hit: f3 | Prompt Shields | On Azure, around any model.
Hit: g7 | Model Armor | On Google Cloud, across a whole team of agents.
Situation: Use a framework for the agent loop
Hit: w5 | Agents on AWS: Strands and AgentCore | Strands runs the loop. The Registry keeps the gate.
Hit: f4 | Microsoft Agent Framework | The framework loops. Your queue approves.
Hit: g2 | Google ADK | Same rule, Google's framework.
Situation: A workflow must wait for a person
Hit: w6 | Approvals through API Gateway, Lambda and Step Functions | A task token, a JWT-protected route and the same approve function.
Situation: The bill is higher than I expected
Hit: w7 | Cost, cache and CloudWatch metrics | Meter each call, cache what is safe to cache, and set a token budget.
Situation: Did my change make it worse?
Hit: w8 | Evaluation gates and failure diagnosis | A regression gate over two measure reports, with no tolerance on safety.
Situation: Host my own model
Hit: w9 | Host your own model on SageMaker | A spend cap before creation and a teardown that cannot be skipped.
Situation: Prove what produced an answer
Hit: w10 | Governance: model cards, decision logs and fairness | A hash-chained decision log with prompt, guardrail and source versions.
Situation: Search must respect who is asking
Hit: f2 | Hybrid search with permissions | Bind groups from the token. No groups means no results.
Hit: g3 | Grounded answers | The same rule in Google's filter.
Situation: Read a photo or a form
Hit: f5 | Photo intake | A strict schema, a confidence field and a check on words in the picture.
Situation: See what a slow run did
Hit: f6 | Traces | One tree per run, with tokens and no crew words.
Situation: Stop an agent from approving its own work
Hit: f7 | Who may approve | Check the client id, because an agent can carry a person's rights.
Hit: g8 | Two services | Give the agent an identity with no route to the approve button.
Situation: The answer sounds right but has no source
Hit: g3 | A support check | Measure how much of the answer rests on a document.
Situation: One agent has too many tools
Hit: g4 | A team of agents | Split by tools, and test who can reach what.
Situation: Reuse instructions across agents
Hit: g5 | Skills | One folder, linted like code.
Situation: The evals pass and it still did harm
Hit: g6 | What trajectories miss | Check the database along with the path.
Situation: The model forgot my instructions
Hit: l2 | The silent cut | A long prompt loses its start, and nothing tells you.
Situation: Will this model run on my laptop?
Hit: l1 | Fit and speed | Weights plus cache, then seconds per job.
Situation: A small model breaks my JSON
Hit: l3 | Forms | The runtime blocks tokens that break the schema.
Situation: Some text must never leave
Hit: l6 | Local first | One guard, called before anything is sent.
:::
