#!/usr/bin/env python3
"""Small, bounded CPU LoRA run for free standard GitHub Actions runners.

This is not QLoRA and is not intended to train large Qwen checkpoints.
"""
from __future__ import annotations
import argparse, hashlib, json, os, random, re
from pathlib import Path
import torch
from datasets import Dataset
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer, DataCollatorForLanguageModeling, Trainer, TrainingArguments

def load_rows(path: Path) -> list[dict]:
    if not path.is_file():
        raise SystemExit(f"Missing reviewed dataset: {path}")
    rows=[]
    seen=set()
    for line_no,line in enumerate(path.read_text(encoding="utf-8").splitlines(),1):
        if not line.strip():
            continue
        try:
            item=json.loads(line)
        except json.JSONDecodeError as exc:
            raise SystemExit(f"Invalid JSON on line {line_no}: {exc}")
        if str(item.get("status","")).lower() not in {"approved","verified","human_verified"}:
            continue
        if not str(item.get("verified_by") or item.get("verifiedBy") or "").strip():
            continue
        q,a=str(item.get("question","")).strip(),str(item.get("answer","")).strip()
        if len(q)<8 or len(a)<20 or len(q)+len(a)>30000:
            continue
        if re.search(r"(?i)(api[_ -]?key|access[_ -]?token|password)\s*[:=]",q+" "+a):
            raise SystemExit(f"Possible secret detected on line {line_no}; refusing to train.")
        digest=hashlib.sha256((q+"\0"+a).encode()).hexdigest()
        if digest in seen:
            continue
        seen.add(digest)
        rows.append({"question":q,"answer":a})
    if len(rows)<20:
        raise SystemExit("At least 20 unique human-approved examples are required.")
    return rows

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--model",default=os.getenv("OSIRIS_BASE_MODEL","Qwen/Qwen3-0.6B"))
    p.add_argument("--dataset",default="training/approved/train.jsonl")
    p.add_argument("--output",default="training-output/qwen-cpu-lora")
    p.add_argument("--max-steps",type=int,default=20)
    a=p.parse_args()
    if not 5<=a.max_steps<=100:
        raise SystemExit("--max-steps must be from 5 to 100 on free CPU runners.")
    torch.set_num_threads(min(4,os.cpu_count() or 1))
    rows=load_rows(Path(a.dataset))
    random.Random(42).shuffle(rows)
    eval_n=max(2,int(len(rows)*0.1))
    train_rows,eval_rows=rows[:-eval_n],rows[-eval_n:]
    tok=AutoTokenizer.from_pretrained(a.model)
    if tok.pad_token is None:
        tok.pad_token=tok.eos_token
    model=AutoModelForCausalLM.from_pretrained(a.model,torch_dtype=torch.float32)
    model.config.use_cache=False
    model=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.05,bias="none",
        task_type="CAUSAL_LM",target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]))
    def encode(batch):
        texts=[f"User: {q}\nAssistant: {ans}{tok.eos_token}" for q,ans in zip(batch["question"],batch["answer"])]
        return tok(texts,truncation=True,max_length=512)
    train_ds=Dataset.from_list(train_rows).map(encode,batched=True,remove_columns=["question","answer"])
    eval_ds=Dataset.from_list(eval_rows).map(encode,batched=True,remove_columns=["question","answer"])
    Path(a.output).mkdir(parents=True,exist_ok=True)
    args=TrainingArguments(output_dir=a.output,max_steps=a.max_steps,per_device_train_batch_size=1,
        per_device_eval_batch_size=1,gradient_accumulation_steps=4,learning_rate=1e-4,warmup_steps=1,
        logging_steps=1,eval_strategy="steps",eval_steps=max(5,a.max_steps//2),
        save_strategy="no",report_to="none",use_cpu=True,fp16=False,bf16=False,
        dataloader_num_workers=0,optim="adamw_torch",seed=42)
    trainer=Trainer(model=model,args=args,train_dataset=train_ds,eval_dataset=eval_ds,
        data_collator=DataCollatorForLanguageModeling(tokenizer=tok,mlm=False))
    trainer.train()
    metrics=trainer.evaluate()
    model.save_pretrained(a.output)
    tok.save_pretrained(a.output)
    report={"base_model":a.model,"method":"CPU LoRA (not QLoRA)","approved_examples":len(rows),
        "train_examples":len(train_rows),"eval_examples":len(eval_rows),"max_steps":a.max_steps,
        "metrics":metrics,"candidate_data_used":False,"base_model_modified":False}
    Path(a.output,"osiris-training-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=="__main__":
    main()
