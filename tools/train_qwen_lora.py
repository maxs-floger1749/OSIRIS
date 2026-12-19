#!/usr/bin/env python3
"""Train a Qwen LoRA adapter from explicitly approved OSIRIS examples.

Candidate data is deliberately rejected. Every record must carry status=approved
(or verified) and a non-empty verified_by field.
"""
from __future__ import annotations

import argparse
import json
import os
import random
from pathlib import Path

import torch
from datasets import Dataset
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    DataCollatorForLanguageModeling,
    Trainer,
    TrainingArguments,
)

def read_approved(path: Path) -> list[dict]:
    if not path.is_file():
        raise SystemExit(f"Approved dataset not found: {path}. Add training/approved/train.jsonl first.")
    rows: list[dict] = []
    rejected = 0
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
            status = str(item.get("status", "")).lower()
            verified_by = str(item.get("verified_by") or item.get("verifiedBy") or "").strip()
            if status not in {"approved", "verified", "human_verified"} or not verified_by:
                rejected += 1
                continue
            question = str(item.get("question", "")).strip()
            answer = str(item.get("answer", "")).strip()
            if not question or not answer:
                messages = item.get("messages", [])
                if isinstance(messages, list):
                    question = next((str(m.get("content", "")).strip() for m in messages if m.get("role") == "user"), "")
                    answer = next((str(m.get("content", "")).strip() for m in reversed(messages) if m.get("role") == "assistant"), "")
            if len(question) < 8 or len(answer) < 20:
                rejected += 1
                continue
            rows.append({"question": question, "answer": answer})
        except (json.JSONDecodeError, TypeError, AttributeError):
            rejected += 1
    print(f"Approved examples loaded: {len(rows)}; rejected/unapproved: {rejected}")
    if len(rows) < 20:
        raise SystemExit("Need at least 20 human-approved examples. Candidate examples are never trained.")
    return rows

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default="training/approved/train.jsonl")
    parser.add_argument("--model", default=os.getenv("OSIRIS_BASE_MODEL", "Qwen/Qwen3-4B"))
    parser.add_argument("--output", default="training-output/qwen-lora")
    parser.add_argument("--max-steps", type=int, default=200)
    parser.add_argument("--max-length", type=int, default=1024)
    args = parser.parse_args()

    if args.max_steps < 10 or args.max_steps > 2000:
        raise SystemExit("--max-steps must be between 10 and 2000.")
    if not torch.cuda.is_available():
        raise SystemExit("CUDA GPU is required. Refusing to run a slow CPU fine-tune.")
    print(f"GPU: {torch.cuda.get_device_name(0)}")
    rows = read_approved(Path(args.dataset))
    random.Random(42).shuffle(rows)
    split = max(2, int(len(rows) * 0.9))
    train_rows, eval_rows = rows[:split], rows[split:]
    if not eval_rows:
        train_rows, eval_rows = rows[:-2], rows[-2:]

    tokenizer = AutoTokenizer.from_pretrained(args.model, trust_remote_code=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    tokenizer.padding_side = "right"

    compute_dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    quant = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=compute_dtype,
    )
    model = AutoModelForCausalLM.from_pretrained(
        args.model,
        quantization_config=quant,
        device_map="auto",
        trust_remote_code=True,
    )
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(model)
    model.gradient_checkpointing_enable()
    lora = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    def encode(batch):
        texts = [
            f"<|im_start|>user\n{q}<|im_end|>\n<|im_start|>assistant\n{a}<|im_end|>"
            for q, a in zip(batch["question"], batch["answer"])
        ]
        return tokenizer(texts, truncation=True, max_length=args.max_length)

    train_ds = Dataset.from_list(train_rows).map(encode, batched=True, remove_columns=["question", "answer"])
    eval_ds = Dataset.from_list(eval_rows).map(encode, batched=True, remove_columns=["question", "answer"])
    Path(args.output).mkdir(parents=True, exist_ok=True)

    training_args = TrainingArguments(
        output_dir=args.output,
        max_steps=args.max_steps,
        per_device_train_batch_size=1,
        per_device_eval_batch_size=1,
        gradient_accumulation_steps=8,
        learning_rate=2e-4,
        warmup_ratio=0.05,
        lr_scheduler_type="cosine",
        logging_steps=5,
        eval_strategy="steps",
        eval_steps=max(10, min(50, args.max_steps // 4)),
        save_strategy="steps",
        save_steps=max(10, min(50, args.max_steps // 4)),
        save_total_limit=2,
        load_best_model_at_end=True,
        metric_for_best_model="eval_loss",
        greater_is_better=False,
        bf16=compute_dtype == torch.bfloat16,
        fp16=compute_dtype == torch.float16,
        gradient_checkpointing=True,
        optim="paged_adamw_8bit",
        report_to="none",
        seed=42,
    )
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        data_collator=DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False),
    )
    trainer.train()
    metrics = trainer.evaluate()
    model.save_pretrained(args.output)
    tokenizer.save_pretrained(args.output)
    report = {
        "base_model": args.model,
        "adapter_type": "LoRA",
        "quantization": "4-bit NF4 QLoRA",
        "approved_examples": len(rows),
        "train_examples": len(train_rows),
        "eval_examples": len(eval_rows),
        "max_steps": args.max_steps,
        "metrics": metrics,
        "candidate_data_used": False,
        "automatic_release": False,
    }
    Path(args.output, "osiris-training-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
