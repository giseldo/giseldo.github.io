---
title: "Sua IA local está lenta? Talvez o culpado seja o programa"
subtitle: "O mesmo Qwen4-35B-A3B, no mesmo computador, rodando devagar ou rápido conforme a configuração"
description: "As quatro escolhas que mais pesam na velocidade de um modelo local, um passo a passo com llama.cpp numa placa de 6 GB e um script em Python para medir tokens por segundo."
author: "Giseldo Neo"
date: "2026-12-28T03:20:00-03:00"
share_img: "/images/qwen4-app/capa-app-lento.png"
draft: false
tags: ["Inteligência Artificial", "Qwen", "llama.cpp", "Python", "Google Colab"]
categories: ["tutoriais"]
---

![Sua IA local está lenta? Talvez o culpado seja o programa, não o computador](/images/qwen4-app/capa-app-lento.png)

## A ideia geral

O mesmo modelo de IA, no mesmo computador, pode responder devagar ou rápido dependendo do programa que roda o modelo e de como ele está configurado. Antes de culpar a placa de vídeo, vale olhar para o programa.

Um modelo aberto é só um arquivo de pesos. Quem decide onde cada parte desse arquivo fica (na placa de vídeo ou na memória RAM), quanto contexto reservar e quais atalhos usar é o programa que você abre para conversar com ele, como o llama.cpp, o Ollama ou o LM Studio.

Neste post você vai entender as quatro escolhas que mais pesam na velocidade, rodar o Qwen4-35B-A3B (lançado pela Alibaba em 4 de dezembro de 2026) num notebook com placa de 6 GB e medir os tokens por segundo com um script em Python. No fim há uma versão no Google Colab para quem não tem placa de vídeo.

## Por que o programa muda a velocidade

A placa de vídeo é muito mais rápida que o processador para fazer as contas do modelo, mas tem pouca memória. Tudo o que não cabe nela vai para a RAM, que é mais lenta. O programa decide essa divisão, e é aí que a velocidade se ganha ou se perde.

![O programa decide o que vai para a placa de vídeo e o que fica na memória RAM](/images/qwen4-app/alavancas-velocidade.png)

As quatro escolhas que mais pesam:

1. **Onde ficam as camadas.** Cada camada que fica na placa roda rápido; cada uma que vai para a RAM roda devagar. Alguns programas escolhem isso sozinhos e erram para o lado seguro, deixando a placa meio vazia.
2. **Onde ficam os especialistas.** Modelos do tipo MoE (mistura de especialistas) têm muitos pesos, mas usam só uma parte por palavra. Dá para deixar os especialistas na RAM e manter na placa só o que todo token usa. Isso muda tudo numa placa pequena.
3. **O tamanho da quantização.** Um arquivo de 2 ou 3 bits ocupa bem menos memória que um de 4 ou 8 bits. Cabe mais coisa na placa, com alguma perda de qualidade.
4. **O tamanho do contexto.** O histórico da conversa (o cache KV) também ocupa memória de vídeo. Reservar 1 milhão de tokens quando você só vai usar 8 mil empurra camadas para fora da placa.

Além dessas, programas mais novos têm atalhos como a predição de vários tokens (MTP), em que o modelo chuta os próximos tokens e confere de uma vez. No anúncio do Qwen4, o Hugging Face mediu 22% a mais de velocidade com esse recurso no llama.cpp.

## O modelo do exemplo: Qwen4-35B-A3B

O Qwen4-35B-A3B é o primeiro modelo aberto da família Qwen4, da Alibaba. Ele tem 35 bilhões de parâmetros principais, mas usa só cerca de 3,8 bilhões por token, por isso é um bom caso para mostrar como o programa faz diferença.

| Item | Valor |
| --- | --- |
| Nome | [Qwen4-35B-A3B](https://huggingface.co/blog/qwen4) |
| Lançamento | 04/12/2026, no Hugging Face |
| Parâmetros | ~35 bi principais, ~3,8 bi ativos por token, ~56 bi no total contando a tabela de n-gramas (PLE) |
| Arquitetura | Mistura de especialistas: 256 especialistas, 8 usados por token mais 1 compartilhado |
| Contexto | até 1 milhão de tokens |
| Entradas | texto, imagem e vídeo; saída em texto |
| Licença | Apache-2.0 |
| GGUF oficial | ggml-org/Qwen4-35B-A3B-GGUF (Q4_K_M, Q6_K, Q8_0) |

A tabela de n-gramas (PLE) tem cerca de 20,5 bilhões de parâmetros, e cada token lê só 16 linhas dela. Por isso ela pode ficar na RAM ou até no SSD sem atrapalhar muito. Os especialistas seguem a mesma lógica: cada token usa 9 dos 257.

## Rodando no notebook com 6 GB

O Qwen4-35B-A3B não cabe numa placa de 6 GB, mas roda se a placa e a RAM dividirem o trabalho. A Unsloth indica de 12 a 16 GB somando RAM e memória de vídeo para a versão de 2 bits, então conte com pelo menos 16 GB de RAM no notebook.

- Placa NVIDIA com 6 GB de VRAM e driver atualizado
- 16 GB de RAM ou mais
- Linux, ou Windows com WSL2 (Ubuntu), com o CUDA Toolkit instalado
- Uns 25 GB livres em disco (o arquivo UD-IQ2_XXS tem 23,4 GB)

A versão de 2 bits perde um pouco de qualidade em relação à de 4 bits. Para este teste de velocidade ela serve bem.

![O script Python manda a pergunta ao servidor local, que roda o Qwen4-35B-A3B dividido entre a placa e a RAM, e recebe os tokens e o tempo](/images/qwen4-app/fluxo-medicao.png)

**1. Instale as ferramentas e compile o llama.cpp com suporte à placa:**

```bash
sudo apt update
sudo apt install -y build-essential cmake git python3-pip
pip install -U openai matplotlib

git clone https://github.com/ggml-org/llama.cpp
cd llama.cpp
cmake -B build -DGGML_CUDA=ON
cmake --build build --config Release -j
```

**2. Suba o servidor com as opções padrão.** Na primeira vez ele baixa o modelo do Hugging Face:

```bash
./build/bin/llama-server -hf unsloth/Qwen4-35B-A3B-GGUF:UD-IQ2_XXS \
  --port 8080 --alias qwen4
```

Sem você dizer nada, o llama.cpp reserva o contexto inteiro que o modelo aceita e tenta encaixar o resto na memória que sobra.

**3. Meça** (em outro terminal, com o script da próxima seção):

```bash
python medir_velocidade.py "llama.cpp padrão"
```

**4. Pare o servidor (Ctrl+C) e suba de novo, agora ajustado:**

```bash
./build/bin/llama-server -hf unsloth/Qwen4-35B-A3B-GGUF:UD-IQ2_XXS \
  --port 8080 --alias qwen4 \
  -c 8192 -ngl all --cpu-moe --moe-cache-mib 1024 \
  --load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU
```

O que cada opção faz:

- `-c 8192`: reserva só 8 mil tokens de contexto, o bastante para uma conversa
- `-ngl all`: põe todas as camadas na placa
- `--cpu-moe`: deixa os pesos dos especialistas na RAM
- `--moe-cache-mib 1024`: guarda na placa 1 GB dos especialistas mais usados; suba esse número enquanto não faltar memória
- `--load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU`: deixa a tabela de n-gramas fora da placa e lê só o que precisa, como a Unsloth recomenda

**5. Meça de novo:**

```bash
python medir_velocidade.py "llama.cpp ajustado"
```

O script imprime os tokens por segundo e atualiza o gráfico `velocidade.png` com as duas barras lado a lado. No guia da Unsloth, uma placa de 8 GB foi de cerca de 53 para 95 tokens por segundo só com o cache de especialistas. Numa placa de 6 GB os números serão outros, e é isso que vale a pena medir.

Se preferir o Ollama, o comando `ollama run hf.co/unsloth/Qwen4-35B-A3B-GGUF:UD-IQ2_XXS` baixa o mesmo arquivo. O modelo padrão do Ollama (`ollama run qwen4`) tem 36 GB e não cabe nessa máquina.

## Medindo com Python

O llama.cpp, o Ollama e o LM Studio abrem um servidor local que fala a mesma língua da API da OpenAI. Por isso um único script mede qualquer um deles: basta trocar o endereço.

O script faz a mesma pergunta três vezes, mede quanto tempo o primeiro token demora e quantos tokens por segundo vêm depois dele. Cada resultado entra num arquivo `resultados.csv`, e o gráfico compara tudo o que você já mediu.

```python
"""Mede os tokens por segundo de um modelo servido localmente.

Uso:  python medir_velocidade.py "nome do teste" [endereço] [modelo]
"""
import csv
import sys
import time
from pathlib import Path

import matplotlib.pyplot as plt
from openai import OpenAI

PERGUNTA = "Explique em três parágrafos curtos o que é uma rede neural."
RODADAS = 3          # repete para tirar a média
MAX_TOKENS = 300     # tamanho máximo da resposta
ARQUIVO = Path("resultados.csv")


def medir(url, modelo):
    """Devolve (tokens por segundo, segundos até o primeiro token)."""
    cliente = OpenAI(base_url=url, api_key="local")
    velocidades, esperas = [], []

    for _ in range(RODADAS):
        inicio = time.perf_counter()
        primeiro, pedacos, tokens = None, 0, None

        resposta = cliente.chat.completions.create(
            model=modelo,
            messages=[{"role": "user", "content": PERGUNTA}],
            max_tokens=MAX_TOKENS,
            stream=True,
            stream_options={"include_usage": True},
        )
        for parte in resposta:
            if parte.choices:
                delta = parte.choices[0].delta
                # o Qwen4 pensa antes de responder: o raciocínio também conta
                texto = (delta.content or "") + (getattr(delta, "reasoning_content", None) or "")
                if texto:
                    pedacos += 1
                    if primeiro is None:
                        primeiro = time.perf_counter()
            if parte.usage:
                tokens = parte.usage.completion_tokens

        fim = time.perf_counter()
        tokens = tokens or pedacos  # se o servidor não informar, conta os pedaços
        velocidades.append((tokens - 1) / (fim - primeiro))
        esperas.append(primeiro - inicio)

    return sum(velocidades) / RODADAS, sum(esperas) / RODADAS


def desenhar():
    """Lê todas as medições salvas e desenha o gráfico de barras."""
    with ARQUIVO.open(encoding="utf-8") as f:
        linhas = list(csv.reader(f))
    nomes = [nome for nome, _ in linhas]
    valores = [float(tps) for _, tps in linhas]
    plt.barh(nomes, valores, color="#3b6fd8")
    plt.xlabel("tokens por segundo (maior é melhor)")
    plt.title("Mesmo modelo, configurações diferentes")
    plt.tight_layout()
    plt.savefig("velocidade.png", dpi=150)


if __name__ == "__main__":
    nome = sys.argv[1] if len(sys.argv) > 1 else "teste"
    url = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8080/v1"
    modelo = sys.argv[3] if len(sys.argv) > 3 else "qwen4"

    tps, espera = medir(url, modelo)
    print(f"{nome}: {tps:.1f} tokens/s, primeiro token em {espera:.1f} s")

    with ARQUIVO.open("a", newline="", encoding="utf-8") as f:
        csv.writer(f).writerow([nome, f"{tps:.1f}"])
    desenhar()
    print("Gráfico atualizado em velocidade.png")
```

Para comparar com outros programas, passe o endereço e o nome do modelo de cada um. As portas abaixo são as padrão de cada programa:

```bash
# Ollama
python medir_velocidade.py "Ollama" http://localhost:11434/v1 hf.co/unsloth/Qwen4-35B-A3B-GGUF:UD-IQ2_XXS

# LM Studio (use o nome do modelo que aparece no app)
python medir_velocidade.py "LM Studio" http://localhost:1234/v1 qwen4-35b-a3b
```

Rode um programa de cada vez. Dois servidores com o mesmo modelo não cabem juntos na memória, e um atrapalharia a medição do outro.

## Sem placa de vídeo: Google Colab

Quem não tem placa NVIDIA pode repetir o teste no Google Colab, que empresta de graça uma GPU T4 com 15 GB. Nela o modelo de 2 bits cabe inteiro, então dá para comparar duas configurações no mesmo lugar.

Para abrir, use o link [Abrir no Colab](https://colab.research.google.com/github/giseldo/giseldo.github.io/blob/master/static/files/qwen4-velocidade-colab.ipynb). Se preferir, [baixe o notebook](/files/qwen4-velocidade-colab.ipynb) e, no Colab, vá em Arquivo, depois Fazer upload de notebook. Antes de rodar, troque o ambiente de execução para GPU T4.

O notebook faz cinco coisas:

1. Compila o llama.cpp com suporte à GPU.
2. Grava o mesmo script `medir_velocidade.py` deste post.
3. Sobe o servidor com os especialistas na RAM (`--cpu-moe`) e mede.
4. Sobe de novo com tudo na GPU e mede.
5. Mostra o gráfico com as duas barras.

A parte que sobe e para o servidor é esta:

```python
import subprocess, time, urllib.request

MODELO = "unsloth/Qwen4-35B-A3B-GGUF:UD-IQ2_XXS"
BASE = ["llama.cpp/build/bin/llama-server", "-hf", MODELO,
        "--port", "8080", "--alias", "qwen4", "-c", "8192",
        "--load-mode", "mmap", "--lazy-mode", "on",
        "-ot", "per_layer_token_embd=CPU"]

def subir(extras):
    log = open("servidor.log", "w")
    proc = subprocess.Popen(BASE + extras, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(360):  # espera até 30 minutos (o download é demorado)
        try:
            urllib.request.urlopen("http://localhost:8080/health", timeout=2)
            print("Servidor pronto")
            return proc
        except Exception:
            if proc.poll() is not None:
                raise RuntimeError("O servidor parou. Veja o arquivo servidor.log")
            time.sleep(5)
    raise TimeoutError("O servidor não respondeu a tempo")

def parar(proc):
    proc.terminate()
    proc.wait()

# configuração 1: especialistas na RAM
proc = subir(["-ngl", "all", "--cpu-moe"])
!python medir_velocidade.py "especialistas na RAM"
parar(proc)

# configuração 2: tudo na GPU
proc = subir(["-ngl", "all"])
!python medir_velocidade.py "tudo na GPU"
parar(proc)
```

O download do modelo tem cerca de 23 GB e é feito uma vez por sessão do Colab. Conte com uns 20 minutos entre compilar e baixar antes da primeira medição.

## Fontes

- [Anúncio do Qwen4 no blog do Hugging Face](https://huggingface.co/blog/qwen4), de 04/12/2026: parâmetros, arquitetura, licença, GGUF oficial e o ganho de 22% com MTP
- [Guia da Unsloth para o Qwen4-35B-A3B](https://unsloth.ai/docs/models/qwen4-35b-a3b): tamanhos dos arquivos, memória por quantização, comando recomendado e o teste numa placa de 8 GB
- [Documentação do llama-server](https://raw.githubusercontent.com/ggml-org/llama.cpp/HEAD/tools/server/README.md): opções `-ngl`, `--cpu-moe`, `--moe-cache-mib`, `--fit` e `-c`
- [Guia de instalação do Qwen4 em placas NVIDIA (llmhardware.io)](https://llmhardware.io/guides/qwen-4-nvidia-gpu-setup): tamanho do modelo padrão do Ollama
