import fs from "node:fs";
import path from "node:path";

const KAGGLE_DIR = "G:/Meu Drive/Funny Spitz Family/fabrica-video-mcp/kaggle-worker";
const OUT_NB = "G:/Meu Drive/Funny Spitz Family/FunnySpitz_Colab_GPU_Worker.ipynb";

const wf1 = fs.readFileSync(path.join(KAGGLE_DIR, "workflow_i2v_wan22.json"), "utf-8");
const wf2 = fs.readFileSync(path.join(KAGGLE_DIR, "workflow_acestep_music.json"), "utf-8");

const colabWorkerPy = `import os
import sys
import gc
import json
import time
import glob
import shutil
import random
import subprocess
import urllib.request
from google.cloud import storage
from google.oauth2 import service_account

# 0. Verifica GPU T4 e preserva PyTorch CUDA
import torch as _torch_check
if subprocess.run(["nvidia-smi"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0:
    print("❌ ERRO: GPU T4 não está ativada! Vá em Ambiente de execução -> Alterar tipo de ambiente de execução -> GPU T4.")
    sys.exit(1)
if not _torch_check.cuda.is_available():
    print("🔧 Reinstalando PyTorch com CUDA...")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--force-reinstall", "torch", "torchvision", "torchaudio", "--index-url", "https://download.pytorch.org/whl/cu124"], check=True)

# 1. Autenticação no Google Cloud (Colab Secrets GCP_SA_KEY — 100% automático, sem upload e sem popup!)
BUCKET_NAME = "vinny_dark_channel-video-factory"
creds_dict = None
try:
    from google.colab import userdata
    _sa_secret = userdata.get("GCP_SA_KEY")
    if _sa_secret:
        creds_dict = json.loads(_sa_secret)
        print("🔑 Autenticado automaticamente via Colab Secret GCP_SA_KEY!")
except Exception as _sec_err:
    print("ℹ️ Colab Secret GCP_SA_KEY indisponível, tentando arquivo local:", _sec_err)

if creds_dict is None:
    from google.colab import files
    sa_candidates = [
        "/content/feisty-return-418113-ab24e70468a6.json",
        "/content/drive/MyDrive/Funny Spitz Family/feisty-return-418113-ab24e70468a6.json"
    ]
    sa_path = next((p for p in sa_candidates if os.path.exists(p)), None)
    if not sa_path:
        print("Selecione o arquivo feisty-return-418113-ab24e70468a6.json:")
        up = files.upload()
        sa_path = list(up.keys())[0]
    with open(sa_path, "r", encoding="utf-8") as _f:
        creds_dict = json.load(_f)

credentials = service_account.Credentials.from_service_account_info(creds_dict)
gcs_client = storage.Client(credentials=credentials, project=creds_dict["project_id"])
bucket = gcs_client.bucket(BUCKET_NAME)

QUEUE_BLOB = "fila_producao.json"

def carregar_fila():
    blob = bucket.blob(QUEUE_BLOB)
    if not blob.exists():
        return {"projetos": []}
    return json.loads(blob.download_as_text(encoding="utf-8"))

def salvar_fila(fila):
    blob = bucket.blob(QUEUE_BLOB)
    blob.upload_from_string(json.dumps(fila, indent=2, ensure_ascii=False), content_type="application/json")

fila = carregar_fila()
pendentes = [p for p in fila["projetos"] if p.get("status") in ["pendente", "processando"]]
if not pendentes:
    print("✅ Nenhum projeto pendente na fila!")
    sys.exit(0)

print(f"📋 Encontrados {len(pendentes)} projeto(s) pendente(s) — modo econômico 1 por vez (Colab 12GB RAM).")

# 2. Instala ComfyUI sem sobrescrever PyTorch CUDA
WORK_DIR = "/tmp/ComfyUI"
if not os.path.exists(WORK_DIR):
    subprocess.run(["git", "clone", "https://github.com/comfyanonymous/ComfyUI.git", WORK_DIR], check=True)
    reqs_filtered = [
        l for l in open(f"{WORK_DIR}/requirements.txt").read().splitlines()
        if not l.strip().lower().startswith(("torch", "torchaudio", "torchvision"))
    ]
    open("/tmp/comfy_reqs_no_torch.txt", "w").write("\\n".join(reqs_filtered))
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-r", "/tmp/comfy_reqs_no_torch.txt"], check=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "soundfile", "av", "gguf", "imageio-ffmpeg", "spandrel", "kornia", "torchsde"], check=False)

    custom_nodes = f"{WORK_DIR}/custom_nodes"
    subprocess.run(["git", "clone", "https://github.com/city96/ComfyUI-GGUF.git", f"{custom_nodes}/ComfyUI-GGUF"], check=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-r", f"{custom_nodes}/ComfyUI-GGUF/requirements.txt"], check=True)
    subprocess.run(["git", "clone", "https://github.com/Kosinkadink/ComfyUI-VideoHelperSuite.git", f"{custom_nodes}/ComfyUI-VideoHelperSuite"], check=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-r", f"{custom_nodes}/ComfyUI-VideoHelperSuite/requirements.txt"], check=True)

def baixar_modelo(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if not os.path.exists(dest):
        print(f"⬇️ Baixando {os.path.basename(dest)}...")
        subprocess.run(["wget", "-c", "-q", "-O", dest, url], check=True)

def iniciar_comfy(extra_args):
    comfy_log = open("/tmp/comfy.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "main.py", "--listen", "127.0.0.1", "--port", "8188", "--disable-smart-memory"] + extra_args,
        cwd=WORK_DIR,
        stdout=comfy_log,
        stderr=subprocess.STDOUT
    )
    for _ in range(120):
        if proc.poll() is not None:
            comfy_log.flush()
            print("❌ ComfyUI encerrou antes de iniciar! Log:")
            print(open("/tmp/comfy.log", encoding="utf-8", errors="ignore").read()[-2500:])
            sys.exit(1)
        try:
            urllib.request.urlopen("http://127.0.0.1:8188/history", timeout=2)
            print(f"✅ ComfyUI online ({' '.join(extra_args)})!")
            return proc, comfy_log
        except Exception:
            time.sleep(2)
    print("❌ Timeout aguardando ComfyUI! Log:")
    print(open("/tmp/comfy.log", encoding="utf-8", errors="ignore").read()[-2500:])
    sys.exit(1)

def parar_comfy(proc, log_f):
    try:
        proc.terminate()
        proc.wait(timeout=15)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass
    try:
        log_f.close()
    except Exception:
        pass
    gc.collect()
    time.sleep(2)

def liberar_memoria_comfy():
    try:
        req = urllib.request.Request(
            "http://127.0.0.1:8188/free",
            data=json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        urllib.request.urlopen(req, timeout=10)
    except Exception:
        pass

def enviar_prompt_comfy(workflow_dict):
    req = urllib.request.Request(
        "http://127.0.0.1:8188/prompt",
        data=json.dumps({"prompt": workflow_dict}).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode("utf-8"))["prompt_id"]

def aguardar_conclusao(prompt_id, proc):
    while True:
        if proc.poll() is not None:
            log_tail = open("/tmp/comfy.log", encoding="utf-8", errors="ignore").read()[-2500:]
            raise RuntimeError(f"ComfyUI encerrou durante a geração! Últimas linhas:\\n{log_tail}")
        with urllib.request.urlopen(f"http://127.0.0.1:8188/history/{prompt_id}") as resp:
            hist = json.loads(resp.read().decode("utf-8"))
            if prompt_id in hist:
                return hist[prompt_id]
        time.sleep(3)

with open("/kaggle/working/workflow_i2v_wan22.json", "r") as f:
    WF_I2V = json.load(f)
with open("/kaggle/working/workflow_acestep_music.json", "r") as f:
    WF_ACESTEP = json.load(f)

DEFAULT_NEG = "色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，畸形的，毁容的，静止不动的画面，杂乱的背景，blurry, low quality, distorted glasses, deformed face"

# ==========================================================
# FASE 1: SOMENTE MÚSICAS (ACE-Step 1.5 Turbo, 1 por vez)
# ==========================================================
if any(p.get("musicas") for p in pendentes):
    baixar_modelo(
        "https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files/resolve/main/checkpoints/ace_step_1.5_turbo_aio.safetensors",
        f"{WORK_DIR}/models/checkpoints/ace_step_1.5_turbo_aio.safetensors"
    )
    comfy_proc, comfy_log = iniciar_comfy(["--lowvram"])
    try:
        for projeto in pendentes:
            proj_id = projeto["id"]
            os.makedirs(f"/tmp/{proj_id}", exist_ok=True)
            for m_item in projeto.get("musicas", []):
                m_nome = m_item["nome"]
                gcs_mp3 = f"outputs/{proj_id}/{m_nome}.mp3"
                if bucket.blob(gcs_mp3).exists():
                    print(f"⏭️ Música já existe no GCS, pulando: {gcs_mp3}")
                    continue
                m_seed = int(m_item.get("seed", random.randint(1, 2**31 - 1)))
                m_dur = float(m_item.get("segundos", 32))
                wf_m = json.loads(json.dumps(WF_ACESTEP))
                wf_m["94"]["inputs"]["tags"] = m_item["tags"]
                wf_m["94"]["inputs"]["lyrics"] = m_item["lyrics"]
                wf_m["94"]["inputs"]["seed"] = m_seed
                wf_m["94"]["inputs"]["duration"] = m_dur
                wf_m["94"]["inputs"]["bpm"] = int(m_item.get("bpm", 115))
                wf_m["94"]["inputs"]["language"] = m_item.get("language", "pt")
                wf_m["94"]["inputs"]["keyscale"] = m_item.get("keyscale", "C major")
                wf_m["98"]["inputs"]["seconds"] = m_dur
                wf_m["3"]["inputs"]["seed"] = m_seed
                wf_m["75"]["inputs"]["filename_prefix"] = f"audio/{m_nome}"

                print(f"🎵 [{proj_id}] Compondo '{m_nome}' ({wf_m['94']['inputs']['language']}, {int(m_dur)}s)...")
                pid_m = enviar_prompt_comfy(wf_m)
                aguardar_conclusao(pid_m, comfy_proc)
                gerados_a = sorted(glob.glob(f"{WORK_DIR}/output/audio/{m_nome}*.*"), key=os.path.getmtime)
                if gerados_a:
                    mp3_local = f"/tmp/{proj_id}/{m_nome}.mp3"
                    subprocess.run(["ffmpeg", "-y", "-i", gerados_a[-1], "-c:a", "libmp3lame", "-b:a", "192k", mp3_local], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    bucket.blob(gcs_mp3).upload_from_filename(mp3_local)
                    print(f"✅ Enviada: {gcs_mp3}")
                liberar_memoria_comfy()
    finally:
        parar_comfy(comfy_proc, comfy_log)
    print("🧹 ComfyUI reiniciado e 100% da RAM liberada após as músicas!")

# ==========================================================
# FASE 2: SOMENTE VÍDEOS (Wan 2.2 14B, 1 cena por vez com /free)
# ==========================================================
if any(p.get("cenas") for p in pendentes):
    WAN_MODELOS = [
        ("https://huggingface.co/QuantStack/Wan2.2-I2V-A14B-GGUF/resolve/main/HighNoise/Wan2.2-I2V-A14B-HighNoise-Q3_K_S.gguf", f"{WORK_DIR}/models/unet/wan2.2_i2v_high_noise_14B_Q3_K_S.gguf"),
        ("https://huggingface.co/QuantStack/Wan2.2-I2V-A14B-GGUF/resolve/main/LowNoise/Wan2.2-I2V-A14B-LowNoise-Q3_K_S.gguf", f"{WORK_DIR}/models/unet/wan2.2_i2v_low_noise_14B_Q3_K_S.gguf"),
        ("https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors", f"{WORK_DIR}/models/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors"),
        ("https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors", f"{WORK_DIR}/models/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors"),
        ("https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors", f"{WORK_DIR}/models/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors"),
        ("https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/vae/wan_2.1_vae.safetensors", f"{WORK_DIR}/models/vae/wan_2.1_vae.safetensors"),
    ]
    for url, dest in WAN_MODELOS:
        baixar_modelo(url, dest)

    os.makedirs(f"{WORK_DIR}/input", exist_ok=True)
    ultimo_frame_path = f"{WORK_DIR}/input/ultimo_frame.png"
    comfy_proc, comfy_log = iniciar_comfy(["--lowvram"])
    try:
        for projeto in pendentes:
            proj_id = projeto["id"]
            print(f"\\n=== 🎬 Processando cenas de: {proj_id} ===")
            projeto["status"] = "processando"
            salvar_fila(fila)
            os.makedirs(f"/tmp/{proj_id}", exist_ok=True)
            try:
                for cena in sorted(projeto.get("cenas", []), key=lambda x: x["ordem"]):
                    ordem = cena["ordem"]
                    gcs_clip = f"outputs/{proj_id}/cena_{ordem:03d}.mp4"
                    if bucket.blob(gcs_clip).exists():
                        print(f"⏭️ Cena já existe no GCS, pulando: {gcs_clip}")
                        continue
                    img_inicial_gcs = cena.get("imagem_inicial")
                    if img_inicial_gcs:
                        bucket.blob(img_inicial_gcs).download_to_filename(ultimo_frame_path)
                    seed = random.randint(1, 2**31 - 1)
                    wf = json.loads(json.dumps(WF_I2V))
                    wf["9"]["inputs"]["text"] = cena["prompt"]
                    wf["10"]["inputs"]["text"] = cena.get("prompt_negativo", DEFAULT_NEG)
                    wf["12"]["inputs"]["width"] = int(cena.get("width", 432))
                    wf["12"]["inputs"]["height"] = int(cena.get("height", 768))
                    wf["13"]["inputs"]["noise_seed"] = seed
                    wf["14"]["inputs"]["noise_seed"] = seed

                    print(f"🎥 [{proj_id}] Renderizando cena {ordem} ({wf['12']['inputs']['width']}x{wf['12']['inputs']['height']})...")
                    pid = enviar_prompt_comfy(wf)
                    res_hist = aguardar_conclusao(pid, comfy_proc)
                    gerados = sorted(glob.glob(f"{WORK_DIR}/output/clipe_saida*.mp4"), key=os.path.getmtime)
                    if not gerados:
                        raise RuntimeError(f"Nenhum MP4 gerado: {json.dumps(res_hist)}")
                    clipe_local = f"/tmp/{proj_id}/cena_{ordem:03d}.mp4"
                    shutil.move(gerados[-1], clipe_local)
                    bucket.blob(gcs_clip).upload_from_filename(clipe_local)
                    print(f"✅ Cena enviada para o GCS: {gcs_clip}")
                    liberar_memoria_comfy()
                projeto["status"] = "concluido"
                salvar_fila(fila)
                print(f"🎉 Projeto {proj_id} 100% CONCLUÍDO no GCS!")
            except Exception as e:
                print(f"❌ Erro em {proj_id}: {e}")
                projeto["status"] = f"erro: {str(e)[:200]}"
                salvar_fila(fila)
                raise
    finally:
        parar_comfy(comfy_proc, comfy_log)

print("🏁 Processamento finalizado com sucesso!")
`;

const cell1 = [
  "!pip install -q google-cloud-storage\n",
  "import os\n",
  'os.makedirs("/kaggle/working", exist_ok=True)\n',
  'with open("/kaggle/working/workflow_i2v_wan22.json", "w", encoding="utf-8") as f:\n',
  `    f.write(${JSON.stringify(wf1)})\n`,
  'with open("/kaggle/working/workflow_acestep_music.json", "w", encoding="utf-8") as f:\n',
  `    f.write(${JSON.stringify(wf2)})\n`,
  'print("✅ Workflows ACE-Step 1.5 + Wan 2.2 prontos no Colab (Modo 1 por vez / Baixa RAM)!")\n'
];

const nb = {
  nbformat: 4,
  nbformat_minor: 5,
  metadata: {
    colab: { provenance: [], gpuType: "L4", machine_shape: "hm" },
    kernelspec: { name: "python3", display_name: "Python 3" },
    accelerator: "GPU"
  },
  cells: [
    {
      cell_type: "markdown",
      metadata: {},
      source: [
        "# 🐾 Funny Spitz Family — Worker GPU Colab T4 (Modo 1 por vez / Baixa RAM)\n",
        "\n",
        "- **Fase 1:** Gera somente as músicas (ACE-Step 1.5), envia cada MP3 para o GCS e reinicia o ComfyUI limpando 100% da RAM.\n",
        "- **Fase 2:** Gera 1 cena por vez (Wan 2.2 14B), envia cada MP4 para o GCS imediatamente e chama `/free` entre cada cena (nunca perde progresso — se reexecutar, pula tudo que já foi enviado!).\n"
      ]
    },
    {
      cell_type: "code",
      execution_count: null,
      metadata: {},
      outputs: [],
      source: cell1
    },
    {
      cell_type: "code",
      execution_count: null,
      metadata: {},
      outputs: [],
      source: colabWorkerPy.split("\n").map((l) => l + "\n")
    }
  ]
};

fs.writeFileSync(OUT_NB, JSON.stringify(nb, null, 2), "utf-8");
console.log("✅ Notebook Colab (Modo 1 por vez / Baixa RAM) atualizado em:", OUT_NB);
