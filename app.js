// =========================================================================
// CONFIGURAÇÕES DO PROJETO
// =========================================================================
const WEB3FORMS_ACCESS_KEY = 'fc716171-fdd6-4728-9d05-4d6a7e240f99';
const SUPABASE_URL = 'https://jgphfcioaczytbbqbpow.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_UxtJNxCT-ZXUhgfCAPcpfw_E3QNMOBO';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elementos da tela
const form = document.getElementById('form-chamado');
const telaFormulario = document.getElementById('tela-formulario');
const telaSucesso = document.getElementById('tela-sucesso');
const secaoHistorico = document.getElementById('secao-historico');
const listaChamados = document.getElementById('lista-chamados');

const inputNome = document.getElementById('nome');
const inputTelefone = document.getElementById('telefone');
const inputCasa = document.getElementById('casa');
const inputMensagem = document.getElementById('mensagem');
const btnEnviar = document.getElementById('btn-enviar');

// 1. Máscara automática de telefone para facilitar digitação no celular
inputTelefone.addEventListener('input', (e) => {
  let valor = e.target.value.replace(/\D/g, '');
  if (valor.length > 11) valor = valor.slice(0, 11);

  if (valor.length > 6) {
    e.target.value = `(${valor.slice(0, 2)}) ${valor.slice(2, 7)}-${valor.slice(7)}`;
  } else if (valor.length > 2) {
    e.target.value = `(${valor.slice(0, 2)}) ${valor.slice(2)}`;
  } else if (valor.length > 0) {
    e.target.value = `(${valor}`;
  }
});

// 2. Autopreencher Nome, Telefone e Casa se o morador já usou antes no mesmo celular
function carregarDadosSalvosMorador() {
  const dadosSalvos = JSON.parse(localStorage.getItem('morador_dados') || '{}');
  if (dadosSalvos.nome) inputNome.value = dadosSalvos.nome;
  if (dadosSalvos.telefone) inputTelefone.value = dadosSalvos.telefone;
  if (dadosSalvos.casa) inputCasa.value = dadosSalvos.casa;
}

// 3. Validação amigável campo a campo
function validarFormulario() {
  let valido = true;

  const campos = [
    { input: inputNome, erroId: 'erro-nome', condicao: inputNome.value.trim().length >= 3 },
    { input: inputTelefone, erroId: 'erro-telefone', condicao: inputTelefone.value.replace(/\D/g, '').length >= 10 },
    { input: inputCasa, erroId: 'erro-casa', condicao: inputCasa.value.trim().length >= 1 },
    { input: inputMensagem, erroId: 'erro-mensagem', condicao: inputMensagem.value.trim().length >= 5 }
  ];

  campos.forEach(({ input, erroId, condicao }) => {
    const msgErro = document.getElementById(erroId);
    if (!condicao) {
      input.classList.add('invalido');
      msgErro.classList.add('visivel');
      valido = false;
    } else {
      input.classList.remove('invalido');
      msgErro.classList.remove('visivel');
    }
  });

  return valido;
}

// 4. Envio do Chamado (Supabase + Notificação por E-mail)
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validarFormulario()) return;

  btnEnviar.disabled = true;
  btnEnviar.textContent = 'ENVIANDO, AGUARDE...';

  const protocolo = '#' + Math.floor(1000 + Math.random() * 9000);
  const novoChamado = {
    protocolo: protocolo,
    nome_completo: inputNome.value.trim(),
    telefone: inputTelefone.value.trim(),
    casa: inputCasa.value.trim(),
    mensagem: inputMensagem.value.trim(),
    status: 'Recebido'
  };

  try {
    // Salva no Supabase
    const envioBanco = supabaseClient
      .from('chamados')
      .insert([novoChamado]);

    // Envia e-mail formatado em tabela
    const envioEmail = fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        access_key: WEB3FORMS_ACCESS_KEY,
        template: 'table',
        subject: `🔔 Novo Chamado ${protocolo} - ${novoChamado.casa} (${novoChamado.nome_completo})`,
        from_name: 'Condomínio Mirante da Lagoa',
        Protocolo: protocolo,
        Morador: novoChamado.nome_completo,
        Unidade: novoChamado.casa,
        Telefone: novoChamado.telefone,
        Link_WhatsApp: `https://wa.me/55${novoChamado.telefone.replace(/\D/g, '')}`,
        Mensagem: novoChamado.mensagem
      })
    });

    const [resBanco, resEmail] = await Promise.all([envioBanco, envioEmail]);

    if (resBanco.error) throw resBanco.error;
    if (!resEmail.ok) throw new Error('Falha ao enviar e-mail');

    // Salva os dados do morador no navegador
    localStorage.setItem('morador_dados', JSON.stringify({
      nome: novoChamado.nome_completo,
      telefone: novoChamado.telefone,
      casa: novoChamado.casa
    }));

    // Salva o protocolo no histórico local deste aparelho
    const protocolosSalvos = JSON.parse(localStorage.getItem('meus_protocolos') || '[]');
    protocolosSalvos.unshift(protocolo);
    localStorage.setItem('meus_protocolos', JSON.stringify(protocolosSalvos.slice(0, 5)));

    // Mostra tela de sucesso
    document.getElementById('numero-protocolo').textContent = protocolo;
    telaFormulario.classList.add('oculto');
    telaSucesso.classList.remove('oculto');
    inputMensagem.value = '';

    await atualizarHistoricoLocal();
  } catch (err) {
    alert('Não foi possível enviar agora. Verifique sua internet e tente novamente.');
    console.error(err);
  } finally {
    btnEnviar.disabled = false;
    btnEnviar.textContent = 'ENVIAR CHAMADO AGORA';
  }
});

// 5. Botão para abrir outro chamado
document.getElementById('btn-novo-chamado').addEventListener('click', () => {
  telaSucesso.classList.add('oculto');
  telaFormulario.classList.remove('oculto');
});

// 6. Consulta automática dos chamados abertos por este aparelho
async function atualizarHistoricoLocal() {
  const protocolos = JSON.parse(localStorage.getItem('meus_protocolos') || '[]');
  if (protocolos.length === 0) return;

  secaoHistorico.classList.remove('oculto');

  const { data, error } = await supabaseClient
    .from('chamados')
    .select('*')
    .in('protocolo', protocolos)
    .order('criado_em', { ascending: false });

  if (error || !data) return;

  listaChamados.innerHTML = data.map(item => {
    const classeStatus = item.status === 'Concluído' ? 'concluido' : '';
    const respostaHtml = item.resposta_sindico 
      ? `<div class="resposta-box"><strong>Resposta do Síndico:</strong> ${item.resposta_sindico}</div>` 
      : '';

    return `
      <div class="item-chamado">
        <div class="item-topo">
          <strong>Protocolo ${item.protocolo}</strong>
          <span class="badge-status ${classeStatus}">${item.status}</span>
        </div>
        <p>${item.mensagem}</p>
        ${respostaHtml}
      </div>
    `;
  }).join('');
}

document.getElementById('btn-atualizar-status').addEventListener('click', atualizarHistoricoLocal);

// Inicialização
carregarDadosSalvosMorador();
atualizarHistoricoLocal();