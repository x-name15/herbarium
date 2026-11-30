---
type: concept
slug: idempotency
title: Idempotency
aliases:
  - idempotent-operations
author: agent
review: reviewed
reviewed_by: user
sources:
  - kind: docs
    ref: https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2
relations:
  - type: complements
    target: circuit-breaker
    reason: Makes retries safe while a circuit breaker protects unhealthy dependencies.
created: "2026-11-30"
updated: "2026-11-30"
---

## What it is

Idempotency is the property that applying the same operation multiple times produces the same system state as applying it once.

## What it does

Prevents duplicate side effects such as double charges or duplicate orders when networks drop responses and clients retry requests.

## How it is generally used

Clients attach a unique idempotency key to write requests, and the server stores the key alongside the outcome so repeated requests return the original result.
