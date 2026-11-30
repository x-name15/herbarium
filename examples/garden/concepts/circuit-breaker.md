---
type: concept
slug: circuit-breaker
title: Circuit Breaker
aliases:
  - cb-pattern
author: agent
review: unreviewed
sources:
  - kind: agent_knowledge
created: "2026-11-30"
updated: "2026-11-30"
---

## What it is

A circuit breaker is a resilience pattern that stops calling a failing dependency after consecutive errors cross a threshold.

## What it does

Fails fast during outages to protect caller resources and allow downstream services time to recover.

## How it is generally used

Wrapped around network clients with closed, open, and half-open states that periodically probe for recovery.
