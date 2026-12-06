// =========================================================================
// CONFIGURAÇÕES DO SUPABASE
// =========================================================================
const SUPABASE_URL = 'https://jgphfcioaczytbbqbpow.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_UxtJNxCT-ZXUhgfCAPcpfw_E3QNMOBO';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elementos da tela
const telaLogin = document.getElementById('tela-login');
const telaPainel = document.getElementById('tela-painel');
const listaContainer = document.getElementById('lista-chamados-sindico');

let filtroAtual = 'pendentes';
let todosChamados = [];

// 1. Verifica se já existe sessão ativa ao abrir a página
async function verificarSessao() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    telaLogin.classList.add('oculto');
    telaPainel.classList.remove('oculto');
    carregarChamados();
  } else {
    telaLogin.classList.remove('oculto');
    telaPainel.classList.add('oculto');
  }
}

// 2. Login do Síndico via Supabase Auth
document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email-login').value.trim();
  const password = document.getElementById('senha-login').value;
  const erroLogin = document.getElementById('erro-login');
  const btnEntrar = document.getElementById('btn-entrar');

  erroLogin.classList.remove('visivel');
  btnEntrar.disabled = true;
  btnEntrar.textContent = 'ENTRANDO...';

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

  btnEntrar.disabled = false;
  btnEntrar.textContent = 'ENTRAR NO PAINEL';

  if (error) {
    erroLogin.classList.add('visivel');
    return;
  }

  verificarSessao();
});

// 3. Sair da conta
document.getElementById('btn-logout').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
  verificarSessao();
});

// 4. Buscar todos os chamados no banco
async function carregarChamados() {
  const { data, error } = await supabaseClient
    .from('chamados')
    .select('*')
    .order('criado_em', { ascending: false });

  if (error) {
    listaContainer.innerHTML = '<p class="mensagem-status-lista">Erro ao carregar chamados.</p>';
    return;
  }

  todosChamados = data || [];
  renderizarChamados();
}

// 5. Exibir cartões filtrados na tela
function renderizarChamados() {
  const filtrados = todosChamados.filter(c => {
    if (filtroAtual === 'pendentes') return c.status !== 'Concluído';
    if (filtroAtual === 'Concluído') return c.status === 'Concluído';
    return true;
  });

  if (filtrados.length === 0) {
    listaContainer.innerHTML = `
      <div class="card mensagem-status-lista">
        Nenhum chamado encontrado nesta aba.
      </div>`;
    return;
  }

  listaContainer.innerHTML = filtrados.map(item => {
    const dataFormatada = new Date(item.criado_em).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

    let classeCard = '';
    let classeBadge = '';
    if (item.status === 'Em Andamento') {
      classeCard = 'andamento';
      classeBadge = 'badge-andamento';
    } else if (item.status === 'Concluído') {
      classeCard = 'concluido';
      classeBadge = 'concluido';
    }

    return `
      <div class="card-chamado-sindico ${classeCard}">
        <div class="cabecalho-ticket">
          <div>
            <strong>${item.protocolo} — ${item.casa} (${item.nome_completo})</strong>
            <div class="info-morador">📞 ${item.telefone} • Aberto em ${dataFormatada}</div>
          </div>
          <span class="badge-status ${classeBadge}">${item.status}</span>
        </div>

        <div class="mensagem-morador">${item.mensagem}</div>

        <div class="controles-resposta">
          <label for="resp-${item.id}">Resposta / Parecer do Síndico (visível ao morador):</label>
          <textarea id="resp-${item.id}" rows="2" placeholder="Ex: Lâmpada substituída hoje pela equipe de manutenção.">${item.resposta_sindico || ''}</textarea>

          <div class="acoes-ticket">
            <button type="button" class="btn-andamento" onclick="atualizarChamado(${item.id}, 'Em Andamento', false)">
              Salvar "Em Andamento"
            </button>
            <button type="button" class="btn-wpp-concluir" onclick="atualizarChamado(${item.id}, 'Concluído', true)">
              ✓ Concluir e Avisar WhatsApp
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// 6. Atualizar status no Supabase + Abrir WhatsApp com mensagem pronta
async function atualizarChamado(id, novoStatus, abrirWhatsApp) {
  const chamado = todosChamados.find(c => c.id === id);
  if (!chamado) return;

  const respostaTexto = document.getElementById(`resp-${id}`).value.trim();

  const { error } = await supabaseClient
    .from('chamados')
    .update({
      status: novoStatus,
      resposta_sindico: respostaTexto || null
    })
    .eq('id', id);

  if (error) {
    alert('Erro ao salvar atualização. Verifique se você está logado.');
    console.error(error);
    return;
  }

  await carregarChamados();

  if (abrirWhatsApp) {
    const telefoneLimpo = chamado.telefone.replace(/\D/g, '');
    const ddiTelefone = telefoneLimpo.startsWith('55') ? telefoneLimpo : `55${telefoneLimpo}`;

    const textoParecer = respostaTexto 
      ? `\n\n*Parecer da administração:* ${respostaTexto}` 
      : '';

    const mensagemWpp = `Olá, *${chamado.nome_completo}* (${chamado.casa})! \uD83C\uDFE0\n\nInformamos que o seu chamado *${chamado.protocolo}* no *Condomínio Mirante da Lagoa* foi marcado como *CONCLUÍDO*.\u2705 \n\n${textoParecer}\n\nQualquer dúvida, estamos à disposição!`;

    const urlWpp = `https://wa.me/${ddiTelefone}?text=${encodeURIComponent(mensagemWpp)}`;
    window.open(urlWpp, '_blank');
  }
}

// 7. Alternar abas de filtro
document.querySelectorAll('.btn-filtro').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.btn-filtro').forEach(b => b.classList.remove('ativo'));
    btn.classList.add('ativo');
    filtroAtual = btn.dataset.filtro;
    renderizarChamados();
  });
});

// Inicialização
verificarSessao();