---
type: usage
slug: genesis--mongodb
title: Genesis uses MongoDB
author: agent
review: unreviewed
sources:
  - kind: repo
    ref: internal/storage/mongo.go@a1b2c3d
created: "2026-11-30"
updated: "2026-11-30"
project: genesis
target: mongodb
decisions:
  - chosen: Reuse a single pooled MongoDB client with explicit per-query context timeouts
    why: Avoids connection churn and bounds tail latency under traffic spikes.
    alternatives:
      - Opening a fresh connection per HTTP request
    ticket: GEN-142
    date: "2026-11-30"
    sources:
      - kind: repo
        ref: internal/storage/mongo.go@a1b2c3d
---

Genesis stores order aggregates and idempotency keys in MongoDB collections indexed by `order_id` and `idempotency_key`.
