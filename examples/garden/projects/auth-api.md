---
type: project
slug: auth-api
title: Auth API
aliases:
  - identity-service
author: agent
review: reviewed
reviewed_by: user
sources:
  - kind: repo
    ref: internal/auth/service.go@d4e5f6a
created: "2026-11-30"
updated: "2026-11-30"
repository:
  remote: github.com/acme/auth-api
  subpath: ""
---

## Summary

Auth API issues short-lived access tokens and validates caller permissions for internal services.

## How it works

Exposes token verification endpoints consumed by downstream services such as Genesis.

## Stack

- Go HTTP service
- Signed JWT tokens
