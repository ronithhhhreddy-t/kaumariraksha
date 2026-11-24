# LoRA fine-tune for Sakhi (NOT RUN in this repo — needs a GPU, e.g. Colab T4 / Kaggle P100).
# 1) pick a base model whose licence allows on-device redistribution and that scores best on your
#    300-question te / hi / en test set (record the licence in docs/MODEL_CARDS/sakhi.md);
# 2) python train_lora.py --base <hf-model-id> --data sakhi.jsonl --out out/
# 3) quantise to 4-bit GGUF for llama.rn on the phone; ship via a signed content pack; keep the
#    citation post-check in packages/core/src/sakhi (the model output is never trusted without it).
import argparse, json, random
random.seed(7)
p = argparse.ArgumentParser(); p.add_argument('--base', required=True); p.add_argument('--data', default='sakhi.jsonl'); p.add_argument('--out', default='out'); a = p.parse_args()
from datasets import Dataset                      # pip install transformers peft datasets accelerate bitsandbytes trl
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import LoraConfig
from trl import SFTTrainer, SFTConfig
rows = [json.loads(l) for l in open(a.data, encoding='utf-8')]
random.shuffle(rows); n = int(len(rows) * 0.9)
tok = AutoTokenizer.from_pretrained(a.base)
model = AutoModelForCausalLM.from_pretrained(a.base, load_in_4bit=True, device_map='auto')
cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj'], task_type='CAUSAL_LM')
trainer = SFTTrainer(model=model, tokenizer=tok, train_dataset=Dataset.from_list(rows[:n]), eval_dataset=Dataset.from_list(rows[n:]), peft_config=cfg,
                     args=SFTConfig(output_dir=a.out, num_train_epochs=3, per_device_train_batch_size=4, learning_rate=2e-4, seed=7, logging_steps=10))
trainer.train(); trainer.save_model(a.out)
