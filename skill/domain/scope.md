## What this skill covers

A domain architecture specification covers one Domain: what it is for, its Products, the capabilities it owns across its Products, the platforms and standards it provides to them, and how its Products work together. It is the parent of the Domain's product architecture specifications.

- **Summarise Products, don't specify them.** For each Product, state its purpose and summarise its PRAs, but leave the Product's own design (its application landscape, data and NFRs) to its product architecture specification. Where the architect supplies a product specification, take its summary from it and cite it.
- **Domain capabilities.** Besides its Products' PRAs, a Domain may have its own capabilities that are cross-product and horizontal (for example a shared customer-notification capability used by several Products). Give each a DCAP ID (DCAP-01, DCAP-02…). Never present a Product's PRA as a Domain capability, or the reverse, unless the architect says so.
- **IDs in a domain specification.** Products: PRD-01, PRD-02…; Domain capabilities: DCAP-nn; a Product's PRA: "PRD-02 / PRA-03"; shared platforms: PLT-nn; domain principles: DP-nn; cross-product integrations: INT-nn; AI use cases: AI-nn; NFR standards: NFR-nn. Use the architect's IDs where given; otherwise assign these without asking, and never reuse a number.
- **Standards in a domain specification.** The TIME disposition and Application IDs standards apply to the Domain's shared platforms, and to any application it names. Knowledge OS is the first source for a platform's application data and classification, as for applications.
- Other Domains are referenced, not specified.
