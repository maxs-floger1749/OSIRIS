#!/usr/bin/env python3
"""Validate the explicitly approved OSIRIS JSONL dataset without training a model."""
from __future__ import annotations
import hashlib, json, re, sys
from pathlib import Path

SOURCE = Path("training/approved/train.jsonl")
OUT = Path("training-output/dataset-validation.json")
MIN_Q, MIN_A = 8, 20
MAX_CHARS = 30000

def main() -> int:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if not SOURCE.is_file():
        report = {"status":"WAITING_FOR_DATA", "source":str(SOURCE), "accepted":0,
                  "rejected":0, "note":"No reviewed dataset committed yet; no model training performed."}
        OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
        print(json.dumps(report, ensure_ascii=False))
        return 0
    accepted, rejected, seen = [], [], set()
    for n, line in enumerate(SOURCE.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
            status = str(item.get("status","")).strip().lower()
            reviewer = str(item.get("verified_by") or item.get("verifiedBy") or "").strip()
            q, a = str(item.get("question","")).strip(), str(item.get("answer","")).strip()
            if not q or not a:
                messages = item.get("messages", [])
                if isinstance(messages, list):
                    q = next((str(x.get("content","")).strip() for x in messages if x.get("role")=="user"), "")
                    a = next((str(x.get("content","")).strip() for x in reversed(messages) if x.get("role")=="assistant"), "")
            reason = None
            if status not in {"approved","verified","human_verified"}:
                reason = "not_human_approved"
            elif not reviewer:
                reason = "missing_reviewer"
            elif len(q) < MIN_Q or len(a) < MIN_A:
                reason = "too_short_or_missing"
            elif len(q)+len(a) > MAX_CHARS:
                reason = "example_too_large"
            elif re.search(r"(?i)(api[_ -]?key|access[_ -]?token|password)\s*[:=]", q+" "+a):
                reason = "possible_secret"
            digest = hashlib.sha256((q+"\0"+a).encode()).hexdigest()
            if not reason and digest in seen:
                reason = "duplicate"
            if reason:
                rejected.append({"line":n,"reason":reason})
            else:
                seen.add(digest)
                accepted.append({"question":q,"answer":a})
        except (json.JSONDecodeError, TypeError, AttributeError):
            rejected.append({"line":n,"reason":"invalid_json_or_shape"})
    report = {
        "status":"READY_FOR_REVIEW" if len(accepted)>=20 else "INSUFFICIENT_APPROVED_DATA",
        "accepted":len(accepted),"rejected":len(rejected),
        "rejection_reasons":{r:sum(x["reason"]==r for x in rejected) for r in sorted({x["reason"] for x in rejected})},
        "minimum_required":20,
        "automatic_fact_check":"NOT_PERFORMED",
        "human_review_required":True,
        "training_performed":False,
    }
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0

if __name__=="__main__":
    sys.exit(main())
