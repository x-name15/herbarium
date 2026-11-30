---
type: usage
slug: genesis--idempotency
title: Genesis uses Idempotency
author: agent
review: unreviewed
sources:
  - kind: repo
    ref: internal/orders/handler.go@a1b2c3d
created: "2026-11-30"
updated: "2026-11-30"
project: genesis
target: idempotency
decisions:
  - chosen: Require an Idempotency-Key header on POST /orders backed by a unique MongoDB index
    why: Guarantees safe client retries without duplicate order creation.
    alternatives:
      - Deduplicating solely in application memory
    ticket: GEN-145
    date: "2026-11-30"
    sources:
      - kind: repo
        ref: internal/orders/handler.go@a1b2c3d
---

Genesis requires callers to supply an `Idempotency-Key` header on order creation and replays the stored response on retries.
