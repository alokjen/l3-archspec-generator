## Domain, Product and Product Area hierarchy

The Wells Fargo capability model has three levels:

- **Domain**: the top level. A Domain has one or more Products, and may also have its own capabilities that cut across its Products (horizontal capabilities). It sets principles, standards and shared platforms that its Products inherit. A domain architecture specification covers one Domain.
- **Product**: a Product belongs to one Domain. Sibling Products in the same Domain are neighbouring products. A product architecture specification covers one Product.
- **Product Areas (PRAs)**: the business capabilities within a Product. A Product contains one or more PRAs. PRAs are the lowest level: do not decompose them, and do not introduce any other levels or groupings.

Always use these names.

**Earlier terms.** Specifications and documents written before this model use L4 domain (now Domain), L3 domain (now Product) and L2 business capability (now PRA), often with capability IDs such as CAP-01. Read them as the new terms. A specification you write uses only the new terms. When updating an earlier specification, convert its terms, and convert its capability IDs to PRA IDs with the same number (CAP-03 becomes PRA-03); record the conversion once in {{CHANGE_LOG}}.
