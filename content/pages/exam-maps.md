---
kind: page
id: exam-maps
title: Where each exam topic is taught
---

Three exams, one table each: [AWS](page:exam-maps#exam-aws), [Microsoft](page:exam-maps#exam-ms) and [Google](page:exam-maps#exam-google).

### AWS: AIP-C01 {#exam-aws}

Task names and weights come from the AIP-C01 exam guide as it stood on December 25, 2026. The [exam guide](https://docs.aws.amazon.com/aws-certification/latest/ai-professional-01/ai-professional-01.html) is the authority, and this table does not replace it. Read it again before you book.

The right-hand column lists topics from the guide that no lesson here builds. Study them from the docs, and try them in a real account when you are ready to spend.

| Task | Taught in | Not built here |
|---|---|---|
|= **Domain 1: Foundation model integration, data management and compliance** (31%) |
| 1.1 Design solutions | Parts 1 and 2: the model seam, the tools and the gate ([1](lesson:m1), [3](lesson:m3), [B2](lesson:b2)) | Architecture patterns beyond this app |
| 1.2 Select and configure models | [W1](lesson:w1), [W2](lesson:w2), [W9](lesson:w9) | SageMaker LoRA adapters, the AppConfig Agent |
| 1.3 Data validation and processing | [W3](lesson:w3) chunking, [W4](lesson:w4) PII masking | Glue and Lambda data pipelines, Transcribe |
| 1.4 Vector stores | [W3](lesson:w3) a small in-memory store | Any managed vector store |
| 1.5 Retrieval | [W3](lesson:w3) hybrid scoring and Knowledge Bases | A reranker model, MCP-based retrieval |
| 1.6 Prompt engineering and governance | [W4](lesson:w4) versioned prompts and Guardrails | Prompt Management service, Prompt Flows |
|= **Domain 2: Implementation and integration** (26%) |
| 2.1 Agentic solutions | [W5](lesson:w5), [2](lesson:m2), [C6](lesson:c6) MCP | Agent Squad, MCP servers on Lambda or ECS, Step Functions ReAct |
| 2.2 Deployment | [W9](lesson:w9), [W6](lesson:w6) | Provisioned throughput |
| 2.3 Enterprise integration | [W6](lesson:w6) | Outposts, Wavelength, a CodePipeline GenAI gateway |
| 2.4 Model API integrations | [W1](lesson:w1) streaming and retries, [W2](lesson:w2) | Nothing named |
| 2.5 Application integration | [W6](lesson:w6) events, [W7](lesson:w7) metrics | Amplify, Amazon Q Developer, Data Automation, Logs Insights, X-Ray |
|= **Domain 3: AI safety, security and governance** (20%) |
| 3.1 Safety controls | [W4](lesson:w4) | Nothing named |
| 3.2 Data security and privacy | [W4](lesson:w4) PII, [W6](lesson:w6) least privilege | VPC endpoints, Lake Formation, Macie |
| 3.3 Governance and compliance | [W10](lesson:w10), [W7](lesson:w7) logging | Glue lineage |
| 3.4 Responsible AI | [W10](lesson:w10), [W8](lesson:w8) | Nothing named |
|= **Domain 4: Operational efficiency and optimization** (12%) |
| 4.1 Cost | [W7](lesson:w7) | Tiering by provisioned throughput |
| 4.2 Performance | [W1](lesson:w1) streaming, [W7](lesson:w7) latency | Load testing |
| 4.3 Monitoring | [W7](lesson:w7), [W8](lesson:w8) golden sets | Dashboards and alarms |
|= **Domain 5: Testing, validation and troubleshooting** (11%) |
| 5.1 Evaluation | [W8](lesson:w8) | The managed Bedrock model evaluation job |
| 5.2 Troubleshooting | [W8](lesson:w8) stop reasons and room check | Nothing named |

### Microsoft: AI-103 {#exam-ms}

Area names and weights come from Microsoft's [AI-103 study guide](https://learn.microsoft.com/credentials/certifications/resources/study-guides/ai-103), skills measured as of April 16, 2026, read on December 31, 2026. The guide is the authority. The right-hand column is what to study from the docs.

| Topic | Taught in | Not built here |
|---|---|---|
|= **Area 1: Plan and manage an Azure AI solution** (25 to 30%) |
| Choose services and models | [F1](lesson:f1), [F2](lesson:f2), [F4](lesson:f4) | Small and code models, Foundry's managed memory |
| Set up and deploy | [F7](lesson:f7), [7](lesson:m7) CI | Deployment types and quotas, a CI/CD run against Foundry |
| Manage, monitor and secure | [F6](lesson:f6), [F7](lesson:f7) | Drift monitoring, private networking |
| Responsible AI | [F3](lesson:f3), [W8](lesson:w8), [W10](lesson:w10) | Foundry's built-in evaluators |
|= **Area 2: Generative AI and agentic solutions** (30 to 35%) |
| Build generative apps | [F1](lesson:f1), [F2](lesson:f2) | The Foundry project SDK |
| Build agents | [F4](lesson:f4) and [G4](lesson:g4) for teams | Foundry Agent Service, Agent Framework orchestrations |
| Optimize and operate | [F6](lesson:f6), [W2](lesson:w2), [W8](lesson:w8) | Reflection loops, fine-tuning |
|= **Area 3: Computer vision** (10 to 15%) |
| Understand images | [F5](lesson:f5) | Video analysis, Content Understanding pipelines |
| Generate images and video |  | All of it |
| Responsible AI for images | [F5](lesson:f5) text found in images | Image content filters, watermarks |
|= **Area 4: Text analysis** (10 to 15%) |
| Extract and structure text | [F5](lesson:f5), [C2](lesson:c2) | Sentiment, Translator |
| Speech |  | Speech to text, text to speech, custom speech |
|= **Area 5: Information extraction** (10 to 15%) |
| Retrieval and grounding | [F2](lesson:f2), [W3](lesson:w3) chunking | Indexers, skillsets, OCR |
| Extract from documents | [F5](lesson:f5) fields from a photo | Content Understanding analyzers, layout |

### Google: Professional Agentic Architect {#exam-google}

Section names and weights come from Google's [exam guide](https://services.google.com/fh/files/misc/professional_agentic_architect_exam_guide_english.pdf), read on December 31, 2026. After the exam come hands-on labs, and both halves count. This table covers the exam only.

| Topic | Taught in | Not built here |
|---|---|---|
|= **Section 1: Build agents with low-code tools** (about 13%) |
| 1.1 Workflows in low-code tools |  | Workflow Builder, CX Agent Studio |
| 1.2 Connect enterprise data | [G3](lesson:g3) the Agent Search half | Gemini Enterprise connectors, multimodal ingestion |
|= **Section 2: Use coding agents** (about 17%) |
| 2.1 Use them well | [C9](lesson:c9), [C6](lesson:c6) MCP | Antigravity, Cloud Workstations |
| 2.2 Customize them | [G5](lesson:g5), [C9](lesson:c9) hooks and subagents | Agents CLI, plugins |
|= **Section 3: Develop custom agents** (about 33%) |
| 3.1 Design and build in code | [G1](lesson:g1), [G2](lesson:g2), [G5](lesson:g5) | Memory Bank, managed sessions |
| 3.2 Bring in company knowledge | [G3](lesson:g3), [C6](lesson:c6) MCP | RAG Engine, Vector Search, BigQuery |
| 3.3 Orchestrate | [G4](lesson:g4) | A2A between services, ADK graph workflows |
|= **Section 4: Evaluate and deploy** (about 22%) |
| 4.1 Evaluate | [G6](lesson:g6), [C7](lesson:c7) graders | The Gen AI evaluation service, continuous evaluation |
| 4.2 Deploy and scale | [G8](lesson:g8), [F6](lesson:f6) tracing | Agent Runtime, GKE, Cloud Trace setup |
|= **Section 5: Secure and govern** (about 15%) |
| 5.1 Security and governance | [G8](lesson:g8) | Agent Identity, Agent Gateway, Agent Registry |
| 5.2 Safe behavior | [G7](lesson:g7), [G8](lesson:g8), [3](lesson:m3) the gate | Passing a user's identity to tools, Sensitive Data Protection |
