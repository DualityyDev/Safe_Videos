const SENHA_PAIS = "ALTERAR_SENHA";
    const EMAIL_PAI_PRINCIPAL = "pais@exemplo.com";
    const SUPABASE_URL = "https://SEU_PROJECTO.supabase.co";
    const SUPABASE_PUBLISHABLE_KEY = "SUA_CHAVE_PUBLICA_SUPABASE";
    const CHAVE_STORAGE = "videos_crianca_lista";
    const CHAVE_STORAGE_REMOVIDOS = "videos_crianca_removidos";
    const CHAVE_TEMA = "videos_crianca_tema";

    let clienteSupabase = null;
    let promesaSupabase = null;

    function carregarScript(src) {
      return new Promise((resolve, reject) => {
        const existente = document.querySelector(`script[src="${src}"]`);
        if (existente) {
          existente.addEventListener("load", resolve, { once: true });
          if (existente.dataset.loaded === "true") resolve();
          return;
        }

        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.onload = () => { script.dataset.loaded = "true"; resolve(); };
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    async function obterClienteSupabase() {
      if (clienteSupabase) return clienteSupabase;
      if (!promesaSupabase) {
        promesaSupabase = carregarScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2")
          .then(() => {
            if (!window.supabase) throw new Error("Supabase indisponível");
            clienteSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
            return clienteSupabase;
          })
          .catch((erro) => { promesaSupabase = null; throw erro; });
      }
      return promesaSupabase;
    }

    let promesaYouTube = null;
    function carregarYouTube() {
      if (window.YT?.Player) return Promise.resolve();
      if (!promesaYouTube) {
        promesaYouTube = carregarScript("https://www.youtube.com/iframe_api");
      }
      return promesaYouTube;
    }

    let modoPais = false;
    let listaVideos = carregarLista();
    let listaCanais = [];
    let playerAtivo = null;
    let videoPermitidoId = null;
    let bloquearMudancaVideo = false;
    let temporizadorAviso = null;
    const CANAIS_CONHECIDOS = {};
    let ultimoVideoId = null;
    let sugestoesJaMostradas = false;
    let fimDetectado = false;
    let monitorFimVideo = null;
    let monitorLegendas = null;
    let tempoAtualVideo = 0;
    let duracaoAtualVideo = 0;

    window.addEventListener("message", (evento) => {
      if (evento.origin !== "https://www.youtube-nocookie.com") return;
      try {
        const dados = typeof evento.data === "string" ? JSON.parse(evento.data) : evento.data;
        if (dados && dados.event === "onStateChange" && Number(dados.info) === 0) {
          if (!fimDetectado) {
            fimDetectado = true;
            clearInterval(monitorFimVideo);
            clearInterval(monitorLegendas);
            mostrarSugestoesFinais();
          }
        }
        if (dados && dados.event === "infoDelivery" && dados.info) {
          if (typeof dados.info.currentTime === "number") tempoAtualVideo = dados.info.currentTime;
          if (typeof dados.info.duration === "number") duracaoAtualVideo = dados.info.duration;

          if (!fimDetectado && duracaoAtualVideo > 0 && tempoAtualVideo >= duracaoAtualVideo - 0.12) {
            if (typeof dados.info.playerState !== "number" || dados.info.playerState === 0) {
              fimDetectado = true;
              clearInterval(monitorFimVideo);
              clearInterval(monitorLegendas);
              enviarComandoYoutube("stopVideo", []);
              mostrarSugestoesFinais();
            }
          }
        }
      } catch (_) {}
    });

    function carregarLista() {
      try {
        return JSON.parse(localStorage.getItem(CHAVE_STORAGE)) || [];
      } catch {
        return [];
      }
    }

    function guardarLista() {
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(listaVideos));
    }

    function obterRemovidos() {
      try {
        return new Set(JSON.parse(localStorage.getItem(CHAVE_STORAGE_REMOVIDOS)) || []);
      } catch {
        return new Set();
      }
    }

    function marcarRemovido(id) {
      const removidos = obterRemovidos();
      removidos.add(id);
      localStorage.setItem(CHAVE_STORAGE_REMOVIDOS, JSON.stringify(Array.from(removidos)));
    }

    function marcarPresente(id) {
      const removidos = obterRemovidos();
      if (removidos.delete(id)) {
        localStorage.setItem(CHAVE_STORAGE_REMOVIDOS, JSON.stringify(Array.from(removidos)));
      }
    }

    async function carregarCanais() {
      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { return; }
      const { data, error } = await cliente
        .from("authorized_channels")
        .select("channel_id,title")
        .order("title", { ascending: true });

      if (!error && data) {
        listaCanais = data;
        renderizarCanais();
      }
    }

    function renderizarCanais() {
      const container = document.getElementById("lista-canais");
      if (!container) return;

      container.innerHTML = "";
      listaCanais.forEach((canal) => {
        const tag = document.createElement("div");
        tag.className = "tag-canal";
        tag.innerHTML = `<span>${canal.title}</span>`;

        const remover = document.createElement("button");
        remover.type = "button";
        remover.textContent = "×";
        remover.title = "Remover canal autorizado";
        remover.onclick = () => removerCanal(canal.channel_id);
        tag.appendChild(remover);
        container.appendChild(tag);
      });
    }

    async function adicionarCanal() {
      const input = document.getElementById("novo-link-canal");
      const erro = document.getElementById("erro-canal");
      const link = input.value.trim();

      if (!link) {
        erro.textContent = "Introduz o link do canal.";
        return;
      }

      let channelId = null;
      let channelTitle = null;
      let title = "Canal do YouTube";
      const idDireto = link.match(/\bUC[a-zA-Z0-9_-]{20,}\b/);
      const canalMatch = link.match(/youtube\.com\/channel\/([^/?#]+)/);
      const handleMatch = link.match(/youtube\.com\/(@[^/?#]+)/);
      const videoMatch = extrairYoutube(link);

      if (idDireto) {
        channelId = idDireto[0];
        title = channelId;
      } else if (canalMatch) {
        channelId = canalMatch[1];
        title = channelId;
      } else if (videoMatch && !videoMatch.isPlaylist) {
        try {
          const response = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoMatch.id}&format=json`);
          if (response.ok) {
            const dados = await response.json();
            title = dados.author_name || title;
            const autorMatch = (dados.author_url || "").match(/channel\/([^/?#]+)/);
            channelId = autorMatch ? autorMatch[1] : null;
          }
        } catch (_) {}
      } else if (handleMatch) {
        const handle = handleMatch[1].toLowerCase();
        channelId = CANAIS_CONHECIDOS[handle] || null;
        title = handle === "@elementanimation" ? "Element Animation" : handle;
        if (!channelId) {
          erro.textContent = "Este @handle ainda não está resolvido. Cole um link de vídeo desse canal ou um link /channel/UC...";
          return;
        }
      }

      if (!channelId) {
        erro.textContent = "Usa um link de canal, um link de vídeo desse canal ou um ID UC...";
        return;
      }

      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { erro.textContent = "Serviço de sincronização indisponível."; return; }
      const { error } = await cliente
        .from("authorized_channels")
        .insert({ channel_id: channelId, title });

      if (error) {
        erro.textContent = "Não foi possível autorizar o canal.";
        return;
      }

      erro.textContent = "Canal autorizado. Nenhum vídeo foi adicionado.";
      input.value = "";
      await carregarCanais();
      await carregarListaSupabase();
    }

    async function removerCanal(channelId) {
      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { return; }
      await cliente.from("authorized_channels").delete().eq("channel_id", channelId);
      await carregarCanais();
    }

    async function carregarListaSupabase() {
      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { return; }
      const { data, error } = await cliente
        .from("videos")
        .select("id,title,is_playlist,channel_id,channel_title")
        .order("created_at", { ascending: true });

      if (!error && data) {
        const removidos = obterRemovidos();
        const existentes = new Map(listaVideos
          .filter((item) => !removidos.has(item.id))
          .map((item) => [item.id, item]));
        data.forEach((item) => {
          marcarPresente(item.id);
          existentes.set(item.id, {
            id: item.id,
            title: item.title,
            isPlaylist: item.is_playlist,
            channelId: item.channel_id,
          channelTitle: item.channel_title
          });
        });

        if (existentes.size > 0) {
          listaVideos = Array.from(existentes.values());
          listaVideos.sort((a, b) => String(a.title).localeCompare(String(b.title)));
          guardarLista();
          renderizar();
        }
      }
    }

    let canalVideos = null;

    function aplicarMudancaRealtime(payload) {
      if (payload.eventType === "INSERT" && payload.new) {
        marcarPresente(payload.new.id);
        const existe = listaVideos.some((item) => item.id === payload.new.id);
        if (!existe) {
          listaVideos.push({
            id: payload.new.id,
            title: payload.new.title,
            isPlaylist: payload.new.is_playlist,
            channelId: payload.new.channel_id,
            channelTitle: payload.new.channel_title
          });
        }
      } else if (payload.eventType === "UPDATE" && payload.new) {
        marcarPresente(payload.new.id);
        const index = listaVideos.findIndex((item) => item.id === payload.new.id);
        if (index >= 0) {
          listaVideos[index] = {
            id: payload.new.id,
            title: payload.new.title,
            isPlaylist: payload.new.is_playlist,
            channelId: payload.new.channel_id,
            channelTitle: payload.new.channel_title
          };
        }
      } else if (payload.eventType === "DELETE" && payload.old) {
        marcarRemovido(payload.old.id);
        listaVideos = listaVideos.filter((item) => item.id !== payload.old.id);
      }

      listaVideos.sort((a, b) => String(a.title).localeCompare(String(b.title)));
      guardarLista();
      renderizar();
    }

    async function iniciarSincronizacaoSupabase() {
      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { return; }
      carregarListaSupabase();
      carregarCanais();

      if (canalVideos) return;
      canalVideos = cliente
        .channel("videos-ao-vivo")
        .on("postgres_changes", { event: "*", schema: "public", table: "videos" }, aplicarMudancaRealtime)
        .subscribe();
    }

    function aplicarTema(temaEscuro) {
      document.body.classList.toggle("modo-escuro", temaEscuro);
      document.getElementById("icone-tema").textContent = temaEscuro ? "☀" : "◐";
      document.getElementById("texto-tema").textContent = temaEscuro ? "Escuro" : "Claro";
      document.getElementById("btn-tema").setAttribute("aria-label", temaEscuro ? "Tema escuro ativo. Mudar para modo claro" : "Tema claro ativo. Mudar para modo escuro");
      document.querySelector('meta[name="theme-color"]').setAttribute("content", temaEscuro ? "#111923" : "#f7fafc");
    }

    function alternarTema() {
      const temaEscuro = !document.body.classList.contains("modo-escuro");
      aplicarTema(temaEscuro);
      localStorage.setItem(CHAVE_TEMA, temaEscuro ? "escuro" : "claro");
    }

    let temporizadorTitulo = null;

    async function detectarTituloYouTube() {
      clearTimeout(temporizadorTitulo);
      const link = document.getElementById("novo-link").value.trim();
      const titulo = document.getElementById("novo-titulo");
      const estado = document.getElementById("estado-titulo");
      const extraido = extrairYoutube(link);

      if (!extraido) {
        estado.textContent = "";
        return;
      }

      if (extraido.isPlaylist) {
        estado.textContent = "Playlist encontrada. Pode alterar o nome.";
        if (!titulo.value.trim()) titulo.value = "Playlist";
        return;
      }

      temporizadorTitulo = setTimeout(async () => {
        estado.textContent = "A procurar título...";
        try {
          const resposta = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${extraido.id}&format=json`);
          if (!resposta.ok) throw new Error("Título indisponível");
          const dados = await resposta.json();
          if (!titulo.value.trim() || titulo.dataset.auto === "true") {
            titulo.value = dados.title || "Vídeo";
            titulo.dataset.auto = "true";
          }
          estado.textContent = "Título preenchido automaticamente.";
        } catch (_) {
          estado.textContent = "Título não disponível; pode escrever manualmente.";
        }
      }, 450);
    }

    function extrairYoutube(url) {
      const playlistMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
      if (playlistMatch && (url.includes("playlist") || !url.includes("v="))) {
        return { id: playlistMatch[1], isPlaylist: true };
      }
      const videoMatch = url.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/);
      if (videoMatch) {
        return { id: videoMatch[1], isPlaylist: false };
      }
      return null;
    }

    function aplicarProporcaoCartoes() {
      const mobile = window.matchMedia("(max-width: 560px)").matches;
      document.querySelectorAll(".cartao-thumb").forEach((thumb) => {
        thumb.style.width = "100%";
        thumb.style.height = "0";
        thumb.style.paddingBottom = "56.25%";
        thumb.style.position = "relative";
      });

      document.querySelectorAll(".cartao").forEach((card) => {
        card.style.height = "100%";
        card.style.gridTemplateRows = mobile ? "auto 64px" : "auto 72px";
      });

      document.querySelectorAll(".cartao .titulo").forEach((titulo) => {
        titulo.style.height = mobile ? "64px" : "72px";
        titulo.style.minHeight = mobile ? "64px" : "72px";
      });
    }

    function renderizar() {
      const grelha = document.getElementById("grelha-videos");
      grelha.innerHTML = "";

      const contador = document.getElementById("contador-videos");
      if (contador) contador.textContent = `${listaVideos.length} ${listaVideos.length === 1 ? "vídeo" : "vídeos"}`;

      if (listaVideos.length === 0) {
        grelha.style.display = "block";
        grelha.innerHTML = `<div class="vazio">Ainda não há vídeos.<br>Toque em <strong>🔒 Pais</strong> no canto superior direito para adicionar.</div>`;
        return;
      }

      grelha.style.display = "grid";
      listaVideos.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "cartao" + (item.isPlaylist ? " playlist" : "");
        card.dataset.videoId = item.id;
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.setAttribute("aria-label", `Abrir ${item.title}`);
        card.onclick = () => { if (!modoPais) abrirVideo(item); };
        card.onkeydown = (evento) => {
          if ((evento.key === "Enter" || evento.key === " ") && !modoPais) {
            evento.preventDefault();
            abrirVideo(item);
          }
        };

        const btnApagar = document.createElement("button");
        btnApagar.className = "btn-apagar";
        btnApagar.textContent = "✕";
        btnApagar.onclick = async (e) => {
          e.stopPropagation();
          const videoRemovido = listaVideos[index];
          marcarRemovido(videoRemovido.id);
          let cliente;
          try { cliente = await obterClienteSupabase(); }
          catch (_) { return; }
          const { error } = await cliente.from("videos").delete().eq("id", videoRemovido.id);
          if (error) return;
          listaVideos.splice(index, 1);
          guardarLista();
          renderizar();
        };

        const thumb = item.isPlaylist
          ? ""
          : `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
        const prioridade = index < 2 ? 'eager' : 'lazy';
        const fetchPriority = index < 2 ? 'high' : 'low';
        card.innerHTML = `
          <div class="cartao-thumb">
            ${thumb ? `<img class="cartao-thumb-img" src="${thumb}" alt="" loading="${prioridade}" decoding="async" fetchpriority="${fetchPriority}" />` : ""}
            <div class="icone">${item.isPlaylist ? "≡" : "▶"}</div>
            <div class="duracao-badge">${item.duration ? formatarDuracao(item.duration) : (item.isPlaylist ? "Playlist" : "Vídeo")}</div>
          </div>
          <div class="titulo">${item.title}</div>
        `;
        card.appendChild(btnApagar);
        grelha.appendChild(card);
      });

      aplicarProporcaoCartoes();
    }

    function formatarDuracao(segundos) {
      if (!Number.isFinite(segundos) || segundos <= 0) return "Vídeo";
      const total = Math.floor(segundos);
      const horas = Math.floor(total / 3600);
      const minutos = Math.floor((total % 3600) / 60);
      const resto = total % 60;
      return horas > 0
        ? `${horas}:${String(minutos).padStart(2, "0")}:${String(resto).padStart(2, "0")}`
        : `${minutos}:${String(resto).padStart(2, "0")}`;
    }

    function atualizarDuracaoCard(videoId, duracao) {
      const item = listaVideos.find((video) => video.id === videoId);
      if (item) item.duration = duracao;
      const card = Array.from(document.querySelectorAll(".cartao")).find((elemento) => elemento.dataset.videoId === videoId);
      const badge = card?.querySelector(".duracao-badge");
      if (badge) badge.textContent = formatarDuracao(duracao);
    }

    function aoClicarCadeado() {
      if (modoPais) {
        sairModoPais();
      } else {
        document.getElementById("input-pin").value = "";
        document.getElementById("erro-pin").textContent = "";
        document.getElementById("modal-pin").style.display = "flex";
      }
    }

    function fecharModalPin() {
      document.getElementById("modal-pin").style.display = "none";
      const campoSenha = document.getElementById("input-pin");
      campoSenha.type = "password";
      document.getElementById("btn-ver-senha").textContent = "👁";
      document.getElementById("btn-ver-senha").setAttribute("aria-label", "Mostrar senha");
    }

    function alternarVisibilidadeSenha() {
      const campoSenha = document.getElementById("input-pin");
      const botao = document.getElementById("btn-ver-senha");
      const mostrar = campoSenha.type === "password";
      campoSenha.type = mostrar ? "text" : "password";
      botao.textContent = mostrar ? "◉" : "👁";
      botao.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
    }

    async function validarPin() {
      const email = EMAIL_PAI_PRINCIPAL;
      const senha = document.getElementById("input-pin").value;
      const erro = document.getElementById("erro-pin");
      erro.textContent = "A entrar...";

      if (senha !== SENHA_PAIS) {
        erro.textContent = "Senha incorreta.";
        return;
      }

      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { erro.textContent = "Serviço indisponível. Tenta novamente."; return; }
      const { data, error } = await cliente.auth.signInWithPassword({ email, password: senha });
      if (error) {
        erro.textContent = "Conta não encontrada ou senha inválida.";
        return;
      }

      const { data: autorizado } = await cliente
        .from("parent_emails")
        .select("email")
        .eq("email", email)
        .maybeSingle();

      if (!autorizado) {
        await cliente.auth.signOut();
        erro.textContent = "Este email não está autorizado como responsável.";
        return;
      }

      fecharModalPin();
      modoPais = true;
      document.getElementById("painel-pais").style.display = "block";
      document.getElementById("barra-topo").classList.add("modo-pais");
      document.getElementById("titulo-topo").textContent = "Menu dos Pais";
      document.getElementById("btn-cadeado").innerHTML = '<span aria-hidden="true">×</span><span>Sair</span>';
      document.getElementById("conteudo").classList.add("modo-pais-ativo");
    }

    function sairModoPais() {
      modoPais = false;
      document.getElementById("painel-pais").style.display = "none";
      document.getElementById("barra-topo").classList.remove("modo-pais");
      document.getElementById("titulo-topo").textContent = "Os Meus Vídeos";
      document.getElementById("btn-cadeado").innerHTML = '<span aria-hidden="true">🛡</span><span>Pais</span>';
      document.getElementById("conteudo").classList.remove("modo-pais-ativo");
    }

    async function adicionarResponsavel() {
      const emailInput = document.getElementById("novo-email-pais");
      const erro = document.getElementById("erro-pais");
      const email = emailInput.value.trim().toLowerCase();

      if (!email || !email.includes("@")) {
        erro.textContent = "Introduz um email válido.";
        return;
      }

      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { erro.textContent = "Serviço indisponível."; return; }
      const { error } = await cliente.from("parent_emails").insert({ email });
      if (error) {
        erro.textContent = "Não foi possível autorizar este email.";
        return;
      }

      erro.textContent = "Responsável autorizado.";
      emailInput.value = "";
    }

    async function adicionarVideo() {
      const tituloInput = document.getElementById("novo-titulo");
      const linkInput = document.getElementById("novo-link");
      const erro = document.getElementById("erro-link");

      const extraido = extrairYoutube(linkInput.value.trim());
      if (!extraido) {
        erro.textContent = "Link inválido. Cole um link de vídeo ou playlist do YouTube.";
        return;
      }

      erro.textContent = "";
      document.getElementById("novo-titulo").dataset.auto = "";
      let channelId = null;
      let channelTitle = null;
      if (!extraido.isPlaylist) {
        try {
          const respostaCanal = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${extraido.id}&format=json`);
          if (respostaCanal.ok) {
            const dadosCanal = await respostaCanal.json();
            channelTitle = dadosCanal.author_name || null;
            const autorUrl = dadosCanal.author_url || "";
            const canalMatch = autorUrl.match(/channel\/([^/?#]+)/);
            const handleMatch = autorUrl.match(/(@[^/?#]+)/);
            channelId = canalMatch
              ? canalMatch[1]
              : (handleMatch && CANAIS_CONHECIDOS[handleMatch[1].toLowerCase()]) || null;
          }
        } catch (_) {}
      }

      let cliente;
      try { cliente = await obterClienteSupabase(); }
      catch (_) { erro.textContent = "Serviço indisponível."; return; }
      const { data: sessao } = await cliente.auth.getSession();
      if (!sessao || !sessao.session) {
        erro.textContent = "Entra novamente como responsável antes de adicionar.";
        return;
      }

      const novoVideo = {
        id: extraido.id,
        title: tituloInput.value.trim() || (extraido.isPlaylist ? "Playlist" : "Vídeo"),
        is_playlist: extraido.isPlaylist,
        channel_id: channelId,
        channel_title: channelTitle
      };

      marcarPresente(novoVideo.id);
      const { error: erroSupabase } = await cliente.from("videos").insert(novoVideo);
      if (erroSupabase) {
        erro.textContent = `Não foi possível guardar: ${erroSupabase.message || "erro desconhecido"}`;
        return;
      }

      listaVideos.push({
        id: novoVideo.id,
        isPlaylist: novoVideo.is_playlist,
        title: novoVideo.title,
        channelId: novoVideo.channel_id,
        channelTitle: novoVideo.channel_title
      });
      guardarLista();
      tituloInput.value = "";
      linkInput.value = "";
      renderizar();
    }

    function alternarMenuControles() {
      const menu = document.getElementById("menu-controles");
      menu.style.display = menu.style.display === "grid" ? "none" : "grid";
    }

    function enviarComandoYoutube(funcao, args = []) {
      const iframe = document.getElementById("leitor-iframe");
      if (playerAtivo && typeof playerAtivo[funcao] === "function") {
        playerAtivo[funcao](...args);
      } else if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func: funcao, args }), "https://www.youtube-nocookie.com");
      }
    }

    function avancarReproducao(segundos) {
      let atual = tempoAtualVideo;
      if (playerAtivo && typeof playerAtivo.getCurrentTime === "function") {
        atual = playerAtivo.getCurrentTime();
      }

      const destino = Math.max(0, atual + segundos);
      if (playerAtivo && typeof playerAtivo.seekTo === "function") {
        playerAtivo.seekTo(destino, true);
      } else {
        enviarComandoYoutube("seekTo", [destino, true]);
      }
      tempoAtualVideo = destino;
    }

    let videoEmPausa = false;

    function alternarPausaVideo() {
      const botao = document.getElementById("btn-pausar");
      videoEmPausa = !videoEmPausa;

      if (videoEmPausa) {
        if (playerAtivo && typeof playerAtivo.pauseVideo === "function") playerAtivo.pauseVideo();
        else enviarComandoYoutube("pauseVideo", []);
        botao.textContent = "▶";
        botao.setAttribute("aria-label", "Continuar");
      } else {
        if (playerAtivo && typeof playerAtivo.playVideo === "function") playerAtivo.playVideo();
        else enviarComandoYoutube("playVideo", []);
        botao.textContent = "Ⅱ";
        botao.setAttribute("aria-label", "Pausar");
      }
    }

    function mostrarAvisoBloqueio() {
      const aviso = document.getElementById("aviso-bloqueio");
      aviso.style.display = "block";
      clearTimeout(temporizadorAviso);
      temporizadorAviso = setTimeout(() => { aviso.style.display = "none"; }, 2200);
    }

    function iniciarMonitorFimVideo() {
      clearInterval(monitorFimVideo);
      monitorFimVideo = null;
    }

    function desativarLegendas() {
      if (playerAtivo && typeof playerAtivo.setOption === "function") {
        try { playerAtivo.setOption("captions", "track", {}); } catch (_) {}
      }

      const iframe = document.getElementById("leitor-iframe");
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage(JSON.stringify({
          event: "command",
          func: "setOption",
          args: ["captions", "track", {}]
        }), "https://www.youtube-nocookie.com");
      }
    }

    function iniciarMonitorLegendas() {
      clearInterval(monitorLegendas);
      monitorLegendas = null;
      desativarLegendas();
    }

    function configurarBloqueioPlayer() {
      if (typeof YT === "undefined" || !YT.Player) return;

      if (playerAtivo) {
        try { playerAtivo.destroy(); } catch (_) {}
      }

      playerAtivo = new YT.Player("leitor-iframe", {
        events: {
          onReady(event) {
            iniciarMonitorLegendas();
            const dados = event.target.getVideoData();
            videoPermitidoId = dados.video_id || videoPermitidoId;
            if (typeof event.target.getDuration === "function") {
              atualizarDuracaoCard(videoPermitidoId, event.target.getDuration());
            }
            iniciarMonitorFimVideo();
          },
          onStateChange(event) {
            if (event.data === YT.PlayerState.PLAYING || event.data === YT.PlayerState.CUED) {
              desativarLegendas();
              setTimeout(desativarLegendas, 800);
            }

            if (event.data === YT.PlayerState.ENDED) {
              if (!fimDetectado) {
                fimDetectado = true;
                clearInterval(monitorFimVideo);
                try { event.target.stopVideo(); } catch (_) {}
                mostrarSugestoesFinais();
              }
              return;
            }

            if (!bloquearMudancaVideo || !videoPermitidoId) return;

            const dados = event.target.getVideoData();
            if (dados && dados.video_id && dados.video_id !== videoPermitidoId) {
              bloquearMudancaVideo = false;
              event.target.stopVideo();
              event.target.loadVideoById(videoPermitidoId);
              mostrarAvisoBloqueio();
              setTimeout(() => { bloquearMudancaVideo = true; }, 1200);
            }
          }
        }
      });
    }

    function onYouTubeIframeAPIReady() {}

    function mostrarSugestoesFinais() {
      if (sugestoesJaMostradas) return;
      enviarComandoYoutube("pauseVideo", []);
      enviarComandoYoutube("stopVideo", []);
      fimDetectado = true;
      sugestoesJaMostradas = true;

      let candidatos = listaVideos.filter((item) => item.id !== ultimoVideoId);
      if (candidatos.length === 0) {
        candidatos = listaVideos.slice();
      }

      const embaralhados = [];
      while (embaralhados.length < 3) {
        const copia = candidatos.length
          ? candidatos
          : listaVideos.slice();
        if (copia.length === 0) break;
        const embaralhada = [...copia]
          .map((item) => ({ item, peso: Math.random() }))
          .sort((a, b) => a.peso - b.peso)
          .map(({ item }) => item);
        embaralhados.push(...embaralhada);
      }
      const sugestoesUnicas = embaralhados.slice(0, 3);

      const lista = document.getElementById("lista-sugestoes");
      lista.innerHTML = "";

      sugestoesUnicas.forEach((item) => {
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "sugestao";

        const thumb = item.isPlaylist
          ? ""
          : `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
        botao.innerHTML = `
          <div class="sugestao-thumb"${thumb ? ` style="background-image:url('${thumb}')"` : ""}></div>
          <div class="sugestao-titulo"></div>
        `;
        botao.querySelector(".sugestao-titulo").textContent = item.title;
        botao.onclick = () => trocarVideoComNovoIframe(item);
        lista.appendChild(botao);
      });

      document.getElementById("menu-controles").style.display = "none";
      document.getElementById("sugestoes-overlay").style.display = "flex";
    }

    function trocarVideoComNovoIframe(item) {
      document.getElementById("sugestoes-overlay").style.display = "none";
      sugestoesJaMostradas = false;
      fimDetectado = false;
      bloquearMudancaVideo = false;
      clearInterval(monitorFimVideo);
      clearInterval(monitorLegendas);

      if (playerAtivo) {
        try { playerAtivo.destroy(); } catch (_) {}
        playerAtivo = null;
      }

      const iframeAntigo = document.getElementById("leitor-iframe");
      if (iframeAntigo) iframeAntigo.remove();

      const novoIframe = document.createElement("iframe");
      novoIframe.id = "leitor-iframe";
      novoIframe.allow = "autoplay; encrypted-media";
      novoIframe.sandbox = "allow-scripts allow-same-origin allow-presentation";
      novoIframe.style.width = "100%";
      novoIframe.style.height = "100%";
      novoIframe.style.border = "none";
      novoIframe.style.pointerEvents = "none";
      document.getElementById("leitor-overlay").appendChild(novoIframe);

      tempoAtualVideo = 0;
      duracaoAtualVideo = 0;
      abrirVideo(item);
    }

    function abrirVideo(item) {
      const iframe = document.getElementById("leitor-iframe");
      const url = item.isPlaylist
        ? `https://www.youtube-nocookie.com/embed/videoseries?list=${item.id}&rel=0&modestbranding=1&enablejsapi=1&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&loop=0&playsinline=1`
        : `https://www.youtube-nocookie.com/embed/${item.id}?rel=0&modestbranding=1&enablejsapi=1&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&loop=0&playsinline=1&autoplay=1&hl=pt&cc_lang_pref=pt`;
      iframe.src = url;
      ultimoVideoId = item.id;
      sugestoesJaMostradas = false;
      fimDetectado = false;
      videoPermitidoId = item.isPlaylist ? null : item.id;
      bloquearMudancaVideo = true;
      document.getElementById("leitor-overlay").style.display = "block";
      document.getElementById("menu-controles").style.display = "none";

      carregarYouTube().then(() => {
        setTimeout(() => {
          const iframeAtual = document.getElementById("leitor-iframe");
          if (iframeAtual && typeof YT !== "undefined" && YT.Player) {
            configurarBloqueioPlayer();
            iframeAtual.contentWindow.postMessage(JSON.stringify({ event: "listening", id: "safe-videos-player", channel: "widget" }), "https://www.youtube-nocookie.com");
            enviarComandoYoutube("addEventListener", ["onStateChange"]);
          }
        }, 700);
      }).catch(() => {});
    }

    function fecharVideo() {
      bloquearMudancaVideo = false;
      if (playerAtivo) {
        try { playerAtivo.destroy(); } catch (_) {}
        playerAtivo = null;
      }

      let iframe = document.getElementById("leitor-iframe");
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = "leitor-iframe";
        iframe.allow = "autoplay; encrypted-media";
        iframe.sandbox = "allow-scripts allow-same-origin allow-presentation";
        document.getElementById("leitor-overlay").appendChild(iframe);
      } else {
        iframe.src = "";
      }

      document.getElementById("aviso-bloqueio").style.display = "none";
      document.getElementById("menu-controles").style.display = "none";
      document.getElementById("sugestoes-overlay").style.display = "none";
      sugestoesJaMostradas = false;
      clearInterval(monitorFimVideo);
      clearInterval(monitorLegendas);
      document.getElementById("leitor-overlay").style.display = "none";
    }

    window.addEventListener("pagehide", () => {
      clearInterval(monitorFimVideo);
      clearInterval(monitorLegendas);
      if (playerAtivo) {
        try { playerAtivo.destroy(); } catch (_) {}
        playerAtivo = null;
      }
      if (canalVideos) {
        try { canalVideos.unsubscribe(); } catch (_) {}
        canalVideos = null;
      }
    });

    window.addEventListener("pageshow", (evento) => {
      if (evento.persisted) {
        aplicarTema(localStorage.getItem(CHAVE_TEMA) === "escuro");
        renderizar();
        iniciarSincronizacaoSupabase();
      }
    });

    let temporizadorRedimensionamento = null;
    window.addEventListener("resize", () => {
      clearTimeout(temporizadorRedimensionamento);
      temporizadorRedimensionamento = setTimeout(aplicarProporcaoCartoes, 120);
    });

    aplicarTema(localStorage.getItem(CHAVE_TEMA) === "escuro");
    renderizar();
    const iniciarDadosDepoisDaPintura = () => iniciarSincronizacaoSupabase();
    if ("requestIdleCallback" in window) {
      requestIdleCallback(iniciarDadosDepoisDaPintura, { timeout: 2500 });
    } else {
      setTimeout(iniciarDadosDepoisDaPintura, 1200);
    }
  