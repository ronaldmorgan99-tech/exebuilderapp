# Worker Infrastructure Recovery Archive

This directory contains the authoritative infrastructure snapshot (`worker-infrastructure-recovery.tar.gz`) for `windows-build-worker`.

## Contents
- Canonical GitHub Actions workflow: `.github/workflows/windows-build.yml`
- Workflow generators & validation utilities
- Core repository synchronization components
- Safe tree builders and forensic report tools

## Usage
This archive is maintained for disaster recovery to restore the canonical worker repository if external or unauthorized modifications ever damage the build runner pipeline.
