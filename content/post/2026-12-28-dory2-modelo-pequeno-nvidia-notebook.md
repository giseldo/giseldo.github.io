---
title: "Um modelo pequeno da Nvidia rodando no seu notebook"
subtitle: "Como rodar o Nemotron Labs Dory2.0 4B numa placa de 6 GB, ou de graça no Google Colab"
description: "Passo a passo para rodar o Dory2.0 4B da Nvidia localmente com llama.cpp e conversar com ele em Python."
author: "Giseldo Neo"
date: "2026-12-28T01:00:00-03:00"
share_img: "/images/dory/capa-dory.png"
draft: false
tags: ["Inteligência Artificial", "Nvidia", "Dory", "llama.cpp", "Python", "Google Colab"]
categories: ["tutoriais"]
---

![Um modelo pequeno rodando no seu notebook](/images/dory/capa-dory.png)

## A ideia geral

Em 22 de dezembro de 2026 a Nvidia publicou o Nemotron Labs Dory2.0 4B, um modelo de linguagem aberto com 4 bilhões de parâmetros e licença que permite uso comercial. O truque dele é passar o texto várias vezes pelo mesmo bloco de camadas, como quem relê um parágrafo difícil, em vez de empilhar mais camadas.

Isso deixa o modelo pequeno no disco e na memória. A aposta da Nvidia é ganhar raciocínio sem aumentar o tamanho.

Neste post você vai rodar o Dory no seu próprio notebook, numa placa de vídeo com 6 GB, e conversar com ele por um script em Python. Sem nuvem e sem chave de API paga.

## O que é o Dory2.0

O Dory2.0 é um modelo de pesquisa da Nvidia para raciocínio em inglês e código, sucessor do Dory1.0 lançado em outubro.

| Item | Valor |
| --- | --- |
| Nome | [NVIDIA Nemotron Labs Dory2.0 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16) |
| Lançamento | 22/12/2026, no Hugging Face |
| Parâmetros | 4 bilhões |
| Licença | OpenMDW 1.1, uso comercial e não comercial |
| Contexto | até 256 mil tokens |
| Idioma | foco em inglês e código |
| Formatos oficiais | BF16, NVFP4 e [GGUF em BF16](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF) (cerca de 8,2 GB) |
| Antecessor | [Dory1.0 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory1.0-4B-BF16), de 16/10/2026 |

![Arquitetura em laço do Dory2.0: entrada de 14 camadas, bloco recorrente de 24 camadas repetido de 1 a 4 vezes e saída de 14 camadas](/images/dory/arquitetura-dory.png)

Você escolhe na hora de rodar quantas voltas o texto dá pelo bloco do meio. É aí que o modelo pequeno ganha profundidade.

## Requisitos

Uma placa NVIDIA com 6 GB de memória de vídeo basta, desde que você use a versão de 4 bits do modelo.

O arquivo GGUF oficial da Nvidia vem em BF16 e tem cerca de 8,2 GB, então não cabe numa placa de 6 GB. A saída é uma [quantização comunitária de 4 bits](https://huggingface.co/Me-Daniel/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF) (Q4\_K\_M, 2,69 GB), publicada por um usuário do Hugging Face e não pela Nvidia. Ela cabe inteira na placa e ainda sobra memória para o contexto.

- Placa NVIDIA com 6 GB de VRAM e driver atualizado
- Linux, ou Windows com WSL2 (Ubuntu)
- CUDA Toolkit, git, cmake e um compilador C++
- Python 3.10 ou mais novo
- Uns 4 GB livres em disco

O suporte ao Dory ainda não entrou na versão oficial do llama.cpp. Por isso o passo a passo compila a versão indicada pela Nvidia no card do modelo.

## Passo a passo

A ideia é simples: o llama.cpp carrega o modelo na placa e abre um servidor local que fala a mesma língua da API da OpenAI. O seu Python conversa com esse servidor.

![O script Python conversa com o llama-server, que roda o Dory2.0 Q4_K_M na GPU](/images/dory/fluxo-dory.png)

**1. Instale as ferramentas** (Ubuntu ou WSL2, com o CUDA Toolkit já instalado):

```bash
sudo apt update
sudo apt install -y build-essential cmake git python3-pip
pip install -U huggingface_hub openai
```

**2. Compile o llama.cpp com suporte ao Dory.** O card oficial aponta o ramo `nemotron-academia` de um fork, num commit fixo:

```bash
git clone https://github.com/shan18/llama.cpp.git llama-dory
cd llama-dory
git checkout c7a2009584dce855eb7dece379010e89f1ceb521
cmake -B build -DGGML_CUDA=ON
cmake --build build --config Release -j
```

**3. Baixe o modelo de 4 bits:**

```bash
huggingface-cli download Me-Daniel/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF \
  --include "*Q4_K_M*" --local-dir modelos
```

**4. Suba o servidor:**

```bash
./build/bin/llama-server -m modelos/*Q4_K_M*.gguf \
  -ngl 99 -c 8192 --alias dory \
  --override-kv "dory2.num_loops=int:2,dory2.recurrent_kv_cache_mode=str:last_loop"
```

- `-ngl 99` coloca todas as camadas na GPU.
- `-c 8192` limita o contexto a 8 mil tokens, para caber nos 6 GB.
- `num_loops=int:2` faz o bloco do meio rodar 2 vezes. Sem isso o arquivo roda 4 voltas e gasta mais memória.
- `last_loop` guarda o cache só da última volta, do tamanho de uma volta só.

Com o servidor no ar, abra http://127.0.0.1:8080 no navegador para um chat pronto, ou siga para o Python.

## Conversando com o Dory em Python

Tudo cabe numa função: `perguntar(pergunta: str, max_tokens: int = 1024) -> str`. Ela manda a pergunta ao servidor local e devolve o texto da resposta.

```python
from openai import OpenAI

# O servidor local não pede chave; qualquer texto serve.
cliente = OpenAI(base_url="http://127.0.0.1:8080/v1", api_key="local")


def perguntar(pergunta: str, max_tokens: int = 1024) -> str:
    """Envia uma pergunta ao Dory rodando no notebook e devolve a resposta."""
    resposta = cliente.chat.completions.create(
        model="dory",
        messages=[{"role": "user", "content": pergunta}],
        temperature=1.0,  # valores sugeridos no card do modelo
        top_p=0.95,
        max_tokens=max_tokens,
    )
    return resposta.choices[0].message.content


if __name__ == "__main__":
    print(perguntar("Explain in three sentences what a looped language model is."))
```

Para saber se a placa está dando conta, meça a velocidade em tokens por segundo:

```python
import time


def medir_velocidade(pergunta: str) -> float:
    """Devolve quantos tokens por segundo o Dory gerou para a pergunta."""
    inicio = time.perf_counter()
    resposta = cliente.chat.completions.create(
        model="dory",
        messages=[{"role": "user", "content": pergunta}],
        max_tokens=512,
    )
    segundos = time.perf_counter() - inicio
    return resposta.usage.completion_tokens / segundos


print(f"{medir_velocidade('Write a haiku about GPUs.'):.1f} tokens/s")
```

O Dory pensa antes de responder, porque o modo de raciocínio vem ligado por padrão. Por isso a resposta demora um pouco mais, e o servidor pode entregar esse raciocínio num campo separado da resposta final. Perguntas em inglês tendem a sair melhores.

## Sem placa de vídeo? Use o Google Colab

Quem não tem placa NVIDIA pode rodar o Dory de graça no Google Colab, numa GPU Tesla T4 com cerca de 15 GB de memória. Preparei um notebook com o passo a passo inteiro, comentado em português.

O notebook do Colab segue o mesmo passo a passo de cima, só que na nuvem:

1. Confere se a GPU T4 está ligada com `nvidia-smi`.
2. Compila o llama.cpp com suporte ao Dory, só para a T4 (`CMAKE_CUDA_ARCHITECTURES=75`), o que leva alguns minutos.
3. Baixa o modelo de 4 bits com `snapshot_download`, do pacote `huggingface_hub`.
4. Sobe o servidor em segundo plano com `subir_servidor(loops: int = 2)`, que espera o servidor responder antes de seguir.
5. Conversa com o modelo pela mesma função `perguntar` deste post e mede os tokens por segundo.
6. Roda um experimento: a mesma pergunta com 1, 2 e 4 voltas, para comparar tempo e qualidade.

O coração do notebook é a função que liga o servidor:

```python
def subir_servidor(loops: int = 2) -> subprocess.Popen:
    """Liga o llama-server com o Dory usando o número de voltas pedido."""
    global servidor
    if servidor is not None:          # desliga um servidor anterior, se houver
        servidor.terminate()
        servidor.wait()
    log = open("/content/servidor.log", "w")
    servidor = subprocess.Popen(
        [
            "/content/llama-dory/build/bin/llama-server",
            "-m", MODELO, "-ngl", "99", "-c", "8192",
            "--alias", "dory", "--port", "8080",
            "--override-kv",
            f"dory2.num_loops=int:{loops},dory2.recurrent_kv_cache_mode=str:last_loop",
        ],
        stdout=log, stderr=subprocess.STDOUT,
    )
    for _ in range(120):              # espera até 2 minutos
        try:
            urllib.request.urlopen("http://127.0.0.1:8080/health", timeout=1)
            print(f"Servidor pronto com {loops} volta(s).")
            return servidor
        except Exception:
            time.sleep(1)
    raise RuntimeError("O servidor não subiu. Veja /content/servidor.log")
```

Para abrir, use o link [Abrir no Colab](https://colab.research.google.com/github/giseldo/giseldo.github.io/blob/master/static/files/dory2-colab.ipynb). Se preferir, [baixe o notebook](/files/dory2-colab.ipynb) e, no Colab, vá em Arquivo, depois Fazer upload de notebook. Antes de rodar, troque o ambiente de execução para GPU T4.

## Limites

O Dory2.0 é um modelo de pesquisa, e rodar ele hoje no notebook ainda tem arestas.

- **Idioma:** o foco é inglês e código; em português as respostas podem sair fracas.
- **Suporte ainda não oficial:** llama.cpp e vLLM só rodam o Dory com versões tiradas de ramos em teste. O formato do arquivo pode mudar quando o suporte entrar na versão oficial.
- **Quantização comunitária:** o arquivo de 4 bits não é da Nvidia e foi testado pelo autor num Mac, não numa placa NVIDIA. Ele relata respostas repetitivas com 4 voltas.
- **Ollama e LM Studio:** os cards mostram comandos para eles, mas não confirmam que o Dory já funciona lá.
- **Segurança:** o llama-server não tem senha. Deixe ele só no seu computador, sem abrir para a rede.

Um bom experimento para o leitor: rodar a mesma pergunta com 1, 2 e 4 voltas e comparar qualidade e velocidade.

## Fontes

- [Card oficial do Dory2.0 4B (BF16)](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16)
- [GGUF oficial do Dory2.0 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF)
- [Quantização comunitária de 4 bits](https://huggingface.co/Me-Daniel/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF)
- [Card do Dory1.0 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory1.0-4B-BF16)
- [Documentação da Nvidia sobre o Dory2.0 no NeMo AutoModel](https://docs.nvidia.com/nemo/automodel/model-coverage/large-language-models/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16)
