---
type: project
slug: genesis
title: Genesis
aliases:
  - genesis-api
author: agent
review: unreviewed
sources:
  - kind: repo
    ref: cmd/server/main.go@a1b2c3d
relations:
  - type: depends_on
    target: auth-api
    reason: Delegates token issuance and session verification to Auth API.
created: "2026-11-30"
updated: "2026-11-30"
repository:
  remote: github.com/acme/genesis
  subpath: ""
---

## Summary

Genesis is an order-processing backend service handling checkout workflows and asynchronous fulfillment events.

## How it works

Incoming HTTP requests validate authentication tokens through Auth API, persist order state in MongoDB, and enforce idempotent mutations on retryable endpoints.

## Stack

- Go HTTP service
- MongoDB for order documents
- Auth API for identity verification
