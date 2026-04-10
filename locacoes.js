/**
 * MÓDULO DE LOCAÇÕES - LÓGICA DE NEGÓCIO (CRUD)
 * Vanilla JS + LocalStorage
 */

// Chave do localStorage
const STORAGE_KEY = 'alf_locacoes';

// Estado global da aplicação
let locacoes = [];

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
    exibirDataAtual();
    carregarDados();
    renderizarTabela();
});

// ==========================================
// 1. GERENCIAMENTO DE DADOS (LOCALSTORAGE)
// ==========================================
function carregarDados() {
    const dadosSalvos = localStorage.getItem(STORAGE_KEY);
    if (dadosSalvos) {
        locacoes = JSON.parse(dadosSalvos);
    } else {
        locacoes = [];
    }
}

function salvarDadosLocal() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(locacoes));
}

// ==========================================
// 2. CONTROLE DO MODAL E FORMULÁRIO
// ==========================================
function abrirModal(id = null) {
    limparFormulario();
    document.getElementById('modalTitle').textContent = 'Nova Locação';
    
    if (!id) {
        // Nova Locação: preenche a data de retirada por padrão com a data de hoje local
        const hojeIso = new Date().toLocaleDateString('en-CA'); // Evita bug de timezone (YYYY-MM-DD)
        document.getElementById('dataRetirada').value = hojeIso;
    } else {
        // Se for edição, popula os dados do ID
        document.getElementById('modalTitle').textContent = 'Editar Locação';
        preencherFormularioParaEdicao(id);
    }
    
    document.getElementById('modalOverlay').style.display = 'flex';
    // Pequeno delay para a transição do CSS funcionar (opacity e scale)
    setTimeout(() => {
        document.getElementById('modalOverlay').classList.add('active');
    }, 10);
}

function fecharModal() {
    document.getElementById('modalOverlay').classList.remove('active');
    setTimeout(() => {
        document.getElementById('modalOverlay').style.display = 'none';
        limparFormulario();
    }, 300); // Tempo da transição
}

function limparFormulario() {
    document.getElementById('formLocacao').reset();
    document.getElementById('locacaoId').value = '';
    document.getElementById('locacaoRenovadaId').value = '';
    
    // Remover bloqueios readonly de renovação simplificada
    const camposParaDesbloquear = ['equipamento', 'fornecedor', 'obra', 'solicitante', 'operador', 'dataRetirada', 'horimetro'];
    camposParaDesbloquear.forEach(idCampo => {
        const el = document.getElementById(idCampo);
        if(el) {
            el.removeAttribute('readonly');
            el.style.opacity = '1';
        }
    });
}

function formatarMoeda(input) {
    let valor = input.value.replace(/\D/g, ''); // Remove tudo que não for dígito
    if (valor.length === 0) {
        input.value = '';
        return;
    }
    valor = (parseInt(valor) / 100).toFixed(2) + '';
    valor = valor.replace(".", ",");
    valor = valor.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
    input.value = 'R$ ' + valor;
}

// Sistema de Feedback UI
function mostrarToast(mensagem) {
    const toast = document.getElementById('toastNotification');
    if (!toast) return;
    toast.textContent = mensagem;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3800);
}

// ==========================================
// 3. OPERAÇÕES CRUD (CREATE, READ, UPDATE, DELETE)
// ==========================================

// --- CREATE & UPDATE ---
function salvarLocacao(event) {
    event.preventDefault(); // Evita recarregamento da página

    // Coletando dados do formulário
    const locacaoId = document.getElementById('locacaoId').value;
    const renovadaId = document.getElementById('locacaoRenovadaId').value;
    
    const newId = locacaoId ? parseInt(locacaoId) : Date.now();
    let gid = newId;

    if (locacaoId) {
        // Se estamos APENAS editando um registro existente, precisamos manter o elo
        const idxOriginal = locacoes.findIndex(l => l.id === newId);
        if (idxOriginal !== -1) {
            gid = locacoes[idxOriginal].grupoId || newId; // Mantém a corrente
        }
    }

    const novaLocacao = {
        id: newId,
        grupoId: gid, // ID gerado pelo timestamp se for novo
        equipamento: document.getElementById('equipamento').value.trim(),
        fornecedor: document.getElementById('fornecedor').value.trim(),
        obra: document.getElementById('obra').value.trim(),
        solicitante: document.getElementById('solicitante').value.trim(),
        operador: document.getElementById('operador').value.trim(),
        horimetro: document.getElementById('horimetro').value,
        dataRetirada: document.getElementById('dataRetirada').value,
        dataEntrega: document.getElementById('dataEntrega').value,
        tipoCobranca: document.getElementById('tipoCobranca').value,
        valorUnitario: document.getElementById('valorUnitario').value,
        notaFiscal: document.getElementById('notaFiscal').value.trim(),
        status: document.getElementById('statusLocacao').value,
        observacoes: document.getElementById('observacoes').value.trim()
    };

    if (locacaoId) {
        // Modo Edição (Sem Renovar): Acha o index e substitui
        const index = locacoes.findIndex(loc => loc.id === parseInt(locacaoId));
        if (index !== -1) {
            locacoes[index] = novaLocacao;
        }
        mostrarToast('Alteração salva com sucesso!');
    } else {
        // Modo Cadastro Novo OU Renovação
        locacoes.unshift(novaLocacao);
        
        // Regra Especial: Persistência em Cascata se for renovação
        if (renovadaId) {
            const indexOriginal = locacoes.findIndex(l => l.id === parseInt(renovadaId));
            if (indexOriginal !== -1) {
                locacoes[indexOriginal].status = 'Renovado';
            }
            mostrarToast('Contrato anterior encerrado e nova locação gerada com sucesso!');
        } else {
            mostrarToast('Nova locação cadastrada com sucesso!');
        }
    }

    salvarDadosLocal();
    fecharModal();
    renderizarTabela();
}

// --- READ (RENDERIZAÇÃO ACCORDION PAI/FILHO) ---
function renderizarTabela(termoBusca = '') {
    const tbody = document.getElementById('corpoTabela');
    const emptyState = document.getElementById('emptyState');
    tbody.innerHTML = '';

    if (locacoes.length === 0) {
        emptyState.style.display = 'flex';
        tbody.parentElement.style.display = 'none';
        return;
    }

    // Lê o filtro de status atual do select (fallback para 'ativas' se elemento não existir ainda)
    const filtroStatusEl = document.getElementById('filtroStatus');
    const filtroStatus = filtroStatusEl ? filtroStatusEl.value : 'ativas';

    // 1. Agrupamento pelo Elo (grupoId ou fallback pro id se for antigo)
    const grupos = {};
    locacoes.forEach(loc => {
        const idGrupo = loc.grupoId || loc.id;
        if (!grupos[idGrupo]) grupos[idGrupo] = [];
        grupos[idGrupo].push(loc);
    });

    let contagemRender = 0;

    // 2. Renderização Inteligente com suporte ao Filtro de Status
    Object.values(grupos).forEach(grupo => {
        // Ordena: locação com maior ID (mais recente) vira o Pai Ativo no índice 0
        grupo.sort((a, b) => b.id - a.id);

        const locPai = grupo[0];
        const statusPai = locPai.status;

        // --- FILTRO DE STATUS ---
        // 'ativas'     → exibe apenas se o pai NOT está Encerrado (comportamento original)
        // 'encerradas' → exibe apenas grupos cujo pai foi Encerrado
        // 'todas'      → exibe todos sem restrição de status
        if (filtroStatus === 'ativas' && statusPai === 'Encerrada') return;
        if (filtroStatus === 'encerradas' && statusPai !== 'Encerrada') return;
        // filtroStatus === 'todas' → deixa passar tudo

        // Verifica Filtro de texto cruzado no grupo
        if (termoBusca !== '') {
            const match = grupo.some(loc =>
                (loc.equipamento||'').toLowerCase().includes(termoBusca) ||
                (loc.obra||'').toLowerCase().includes(termoBusca) ||
                (loc.fornecedor||'').toLowerCase().includes(termoBusca) ||
                (loc.status||'').toLowerCase().includes(termoBusca)
            );
            if (!match) return;
        }

        contagemRender++;

        const locFilhas = grupo.slice(1);
        const temFilhas = locFilhas.length > 0;
        const toggleID = locPai.grupoId || locPai.id;

        // Renderiza Linha Principal Aberta
        tbody.appendChild(montarHtmlTr(locPai, false, toggleID, temFilhas));

        // Renderiza Filhas Fechadas (Subníveis)
        if (temFilhas) {
            locFilhas.forEach(filha => {
                tbody.appendChild(montarHtmlTr(filha, true, toggleID, false));
            });
        }
    });

    if (contagemRender === 0) {
        emptyState.style.display = 'flex';
        tbody.parentElement.style.display = 'none';
    } else {
        emptyState.style.display = 'none';
        tbody.parentElement.style.display = 'table';
    }
}

// Criador de Elementos de Tabela
function montarHtmlTr(loc, isFilha, toggleID, temFilhas) {
    const tr = document.createElement('tr');
    
    if (isFilha) {
        tr.classList.add('linha-historico');
        tr.classList.add(`grupo-${toggleID}`);
    }

    // Marca visualmente linhas de contratos encerrados (útil na view "Todas")
    if (loc.status === 'Encerrada') {
        tr.classList.add('linha-encerrada');
    }

    let statusDinamico = loc.status;
    let tagPrazo = '';
    
    if (loc.dataEntrega && loc.status !== 'Devolvida' && loc.status !== 'Renovado') {
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0); 
        const [ano, mes, dia] = loc.dataEntrega.split('-');
        const dataAlvo = new Date(ano, mes - 1, dia);
        dataAlvo.setHours(0, 0, 0, 0);
        
        const diffTime = dataAlvo - hoje;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays > 0) {
            tagPrazo = `<div class="prazo-tag prazo-faltam">Faltam ${diffDays} dia(s)</div>`;
        } else if (diffDays === 0) {
            tagPrazo = `<div class="prazo-tag prazo-hoje">Vence hoje!</div>`;
        } else {
            tagPrazo = `<div class="prazo-tag prazo-atrasado">Atrasado há ${Math.abs(diffDays)} dia(s)</div>`;
            statusDinamico = 'Em Atraso'; 
        }
    }
    
    let badgeClass = '';
    switch (statusDinamico) {
        case 'Ativa': badgeClass = 'badge-ativa'; break;
        case 'Em Manutenção': 
        case 'Manutencao': badgeClass = 'badge-manutencao'; break;
        case 'Pendente': badgeClass = 'badge-pendente'; break;
        case 'Devolvida': badgeClass = 'badge-devolvida'; break;
        case 'Em Atraso': badgeClass = 'badge-atrasado'; break;
        case 'Renovado': badgeClass = 'badge-renovado'; break;
        case 'Encerrada': badgeClass = 'badge-encerrada'; break;
        default: badgeClass = 'badge-devolvida';
    }

    const dataRetStr = formatarDataBR(loc.dataRetirada);
    const dataEntStr = loc.dataEntrega ? formatarDataBR(loc.dataEntrega) : 'Em aberto';

    let renderChevron = '';
    if (temFilhas && !isFilha) {
        renderChevron = `
            <button class="chevron-btn chevron-${toggleID}" onclick="toggleHistorico(${toggleID})" title="Expandir Histórico">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
        `;
    }

    tr.innerHTML = `
        <td style="display: flex; align-items: center;">
            ${renderChevron}
            <div>
                <strong>${loc.equipamento}</strong>
                <span class="info-subtext">Op: ${loc.operador || 'N/A'}</span>
            </div>
        </td>
        <td>${loc.obra}</td>
        <td>${loc.fornecedor}</td>
        <td style="white-space: nowrap;">
            ${dataRetStr} <br>
            <span style="color: #64748b; font-size: 11px;">até ${dataEntStr}</span>
            ${tagPrazo}
        </td>
        <td>
            ${loc.valorUnitario} <br>
            <span class="info-subtext">por ${loc.tipoCobranca}</span>
        </td>
        <td>
            <span class="badge ${badgeClass}">${statusDinamico}</span>
        </td>
        <td class="al-center" style="white-space: nowrap;">
            <!-- Botão Histórico: sempre visível -->
            <button class="btn-icon historico-icon" onclick="exibirHistorico('${loc.equipamento}')" title="Extrato Geral">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </button>
            ${loc.status !== 'Encerrada' && !isFilha ? `
            <!-- Botões de operação: apenas para locações ATIVAS (pai não encerrado) -->
            <button class="btn-icon renovar-icon" onclick="abrirRenovacao(${loc.id})" title="Renovar">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            </button>
            <button class="btn-icon encerrar-icon" onclick="encerrarContrato(${loc.id})" title="Encerrar Contrato">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="9 12 11 14 15 10"></polyline></svg>
            </button>
            <button class="btn-icon edit-icon" onclick="editarLocacao(${loc.id})" title="Editar Correção">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
            </button>
            ` : ''}
            <!-- Botão Excluir: sempre visível (permite limpeza do histórico) -->
            <button class="btn-icon delete-icon" onclick="excluirLocacao(${loc.id})" title="Excluir do Banco">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
            </button>
        </td>
    `;
    
    return tr;
}

// Interação Accordion
function toggleHistorico(idAccordion) {
    const filhas = document.querySelectorAll('.grupo-' + idAccordion);
    const botao = document.querySelector('.chevron-' + idAccordion);
    
    if (botao) botao.classList.toggle('expandido');
    
    filhas.forEach(linha => {
        if (linha.classList.contains('visivel')) {
            linha.classList.remove('visivel');
        } else {
            linha.classList.add('visivel');
        }
    });
}

// --- RENOVAÇÃO DE CONTRATO (MODAL ESPECÍFICO E SEGURO) ---
function abrirRenovacao(idLocacaoAntiga) {
    const locacaoAntiga = locacoes.find(loc => loc.id === idLocacaoAntiga);
    if (!locacaoAntiga) return;

    document.getElementById('formRenovacao').reset();
    document.getElementById('renovLocacaoPaiId').value = idLocacaoAntiga;
    
    // Subtítulo dinâmico
    document.getElementById('subtituloRenovacao').textContent = `Renovando: ${locacaoAntiga.equipamento} - Obra: ${locacaoAntiga.obra}`;
    
    // Lógica Inteligente de Datas
    let dtInicioISO = new Date().toLocaleDateString('en-CA');
    let msgFim = "Em aberto (nunca devolvido)";
    
    if (locacaoAntiga.dataEntrega) {
        msgFim = formatarDataBR(locacaoAntiga.dataEntrega);
        const [a, m, d] = locacaoAntiga.dataEntrega.split('-');
        let dataFim = new Date(a, m - 1, d);
        dataFim.setDate(dataFim.getDate() + 1); // Dia seguinte
        
        const hojeLocal = new Date();
        hojeLocal.setHours(0,0,0,0);
        
        if (dataFim < hojeLocal) {
            dtInicioISO = hojeLocal.toLocaleDateString('en-CA');
        } else {
            dtInicioISO = dataFim.toLocaleDateString('en-CA');
        }
    }
    
    document.getElementById('dataFimAnteriorDesc').textContent = msgFim;
    document.getElementById('renovDataInicio').value = dtInicioISO;
    document.getElementById('qtdDiasRenovacao').value = '';
    
    // Complementares
    document.getElementById('renovPeriodo').value = locacaoAntiga.tipoCobranca;
    document.getElementById('renovValor').value = locacaoAntiga.valorUnitario;
    
    // Chama modal
    document.getElementById('modalOverlayRenovacao').style.display = 'flex';
    setTimeout(() => {
        document.getElementById('modalOverlayRenovacao').classList.add('active');
        document.getElementById('renovDataFim').focus();
    }, 50);
}

function fecharModalRenovacao() {
    document.getElementById('modalOverlayRenovacao').classList.remove('active');
    setTimeout(() => {
        document.getElementById('modalOverlayRenovacao').style.display = 'none';
    }, 300);
}

// --- CALCULADORA AUTOMÁTICA DE DATAS (NOVA RENOVAÇÃO) ---
function calcularDataFim() {
    const dataInicInput = document.getElementById('renovDataInicio').value;
    const qtdDiasInput = document.getElementById('qtdDiasRenovacao').value;
    const dataFimInput = document.getElementById('renovDataFim');

    // Validação preventiva: Se usuário zerar dias, limpa a data final
    if (!qtdDiasInput || parseInt(qtdDiasInput) <= 0) {
        dataFimInput.value = '';
        return;
    }
    
    if (!dataInicInput) return;

    const dias = parseInt(qtdDiasInput);

    // Resolução segura de Fuso-Horário
    // Evita usar new Date(string) puro que deslocaria -03:00 caso o servidor julgue GMT local.
    const [ano, mes, dia] = dataInicInput.split('-');
    const baseDate = new Date(ano, mes - 1, dia); 
    
    // O Objeto Date do JS faz o overflow do mês automaticamente
    baseDate.setDate(baseDate.getDate() + dias);
    
    // Montagem YYYY-MM-DD
    const novoAno = baseDate.getFullYear();
    const novoMes = String(baseDate.getMonth() + 1).padStart(2, '0');
    const novoDia = String(baseDate.getDate()).padStart(2, '0');
    
    dataFimInput.value = `${novoAno}-${novoMes}-${novoDia}`;
}

function salvarRenovacao(event) {
    event.preventDefault();
    
    const idLocacaoAntiga = document.getElementById('renovLocacaoPaiId').value;
    const indexAntiga = locacoes.findIndex(loc => loc.id === parseInt(idLocacaoAntiga));
    if (indexAntiga === -1) return;
    
    const locacaoAntiga = locacoes[indexAntiga];
    
    // 1. Encerrar Atualmente e Retroativamente o Passado
    locacaoAntiga.status = 'Renovado';
    if (!locacaoAntiga.dataEntrega) {
        const dataInic = document.getElementById('renovDataInicio').value;
        const [a, m, d] = dataInic.split('-');
        let dataRetro = new Date(a, m - 1, d);
        dataRetro.setDate(dataRetro.getDate() - 1);
        locacaoAntiga.dataEntrega = dataRetro.toLocaleDateString('en-CA');
    }
    
    // 2. Criar o Contrato Faturável do Futuro
    const novoContratoId = Date.now();
    const novoContrato = {
        id: novoContratoId,
        grupoId: locacaoAntiga.grupoId || locacaoAntiga.id, // Forma o Vínculo Accordion
        equipamento: locacaoAntiga.equipamento,
        fornecedor: locacaoAntiga.fornecedor,
        obra: locacaoAntiga.obra,
        solicitante: locacaoAntiga.solicitante,
        operador: locacaoAntiga.operador,
        horimetro: locacaoAntiga.horimetro,
        dataRetirada: document.getElementById('renovDataInicio').value,
        dataEntrega: document.getElementById('renovDataFim').value,
        tipoCobranca: document.getElementById('renovPeriodo').value,
        valorUnitario: document.getElementById('renovValor').value,
        notaFiscal: '', 
        status: 'Ativa',
        observacoes: 'Contrato autogerado por renovação (Vínculo c/ ID: ' + idLocacaoAntiga + ')'
    };
    
    locacoes.unshift(novoContrato);
    
    salvarDadosLocal();
    fecharModalRenovacao();
    renderizarTabela();
    mostrarToast('Contrato anterior encerrado e nova locação gerada com sucesso!');
}

// Handler de edição original
function editarLocacao(id) {
    abrirModal(id);
}

// --- UPDATE (PREENCHER PARA EDIÇÃO) ---
function preencherFormularioParaEdicao(id) {
    const locacao = locacoes.find(loc => loc.id === id);
    if (!locacao) return;

    document.getElementById('locacaoId').value = locacao.id;
    document.getElementById('equipamento').value = locacao.equipamento;
    document.getElementById('fornecedor').value = locacao.fornecedor;
    document.getElementById('obra').value = locacao.obra;
    document.getElementById('solicitante').value = locacao.solicitante;
    document.getElementById('operador').value = locacao.operador;
    document.getElementById('horimetro').value = locacao.horimetro;
    document.getElementById('dataRetirada').value = locacao.dataRetirada;
    document.getElementById('dataEntrega').value = locacao.dataEntrega;
    document.getElementById('tipoCobranca').value = locacao.tipoCobranca;
    document.getElementById('valorUnitario').value = locacao.valorUnitario;
    document.getElementById('notaFiscal').value = locacao.notaFiscal;
    document.getElementById('statusLocacao').value = locacao.status;
    document.getElementById('observacoes').value = locacao.observacoes;
}

// --- DELETE ---
function excluirLocacao(id) {
    if (confirm('Tem certeza que deseja excluir esta locação? Esta ação não pode ser desfeita.')) {
        locacoes = locacoes.filter(loc => loc.id !== id);
        salvarDadosLocal();
        renderizarTabela();
    }
}

// ==========================================
// ENCERRAMENTO DE CONTRATO
// ==========================================
function encerrarContrato(idLocacao) {
    const locacao = locacoes.find(loc => loc.id === idLocacao);
    if (!locacao) return;

    // Preenche o modal com dados dinâmicos
    document.getElementById('encerrarEquipamentoNome').textContent = locacao.equipamento;
    document.getElementById('encerrarLocacaoId').value = idLocacao;

    // Pré-preenche a data de devolução com a data de hoje (formato local YYYY-MM-DD)
    const hojeISO = new Date().toLocaleDateString('en-CA');
    document.getElementById('encerrarDataDevolucao').value = hojeISO;

    // Define a data mínima como a data de retirada/início do ciclo
    if (locacao.dataRetirada) {
        document.getElementById('encerrarDataDevolucao').min = locacao.dataRetirada;
    }

    // Abre o modal
    document.getElementById('modalOverlayEncerramento').style.display = 'flex';
    setTimeout(() => {
        document.getElementById('modalOverlayEncerramento').classList.add('active');
        document.getElementById('encerrarDataDevolucao').focus();
    }, 50);
}

function fecharModalEncerramento() {
    document.getElementById('modalOverlayEncerramento').classList.remove('active');
    setTimeout(() => {
        document.getElementById('modalOverlayEncerramento').style.display = 'none';
    }, 300);
}

function confirmarEncerramento(event) {
    event.preventDefault();

    const idLocacao = parseInt(document.getElementById('encerrarLocacaoId').value);
    const dataDevolucao = document.getElementById('encerrarDataDevolucao').value;

    if (!dataDevolucao) {
        alert('Por favor, informe a data de devolução.');
        return;
    }

    const index = locacoes.findIndex(loc => loc.id === idLocacao);
    if (index === -1) return;

    const locacao = locacoes[index];

    // Validação: data de devolução não pode ser anterior à data de início
    if (locacao.dataRetirada) {
        const [ar, mr, dr] = locacao.dataRetirada.split('-');
        const dataInicio = new Date(ar, mr - 1, dr);
        dataInicio.setHours(0, 0, 0, 0);

        const [ad, md, dd] = dataDevolucao.split('-');
        const dataDev = new Date(ad, md - 1, dd);
        dataDev.setHours(0, 0, 0, 0);

        if (dataDev < dataInicio) {
            alert(`A data de devolução não pode ser anterior à data de retirada (${formatarDataBR(locacao.dataRetirada)}).`);
            return;
        }
    }

    // Atualiza o registro no localStorage
    locacoes[index].status = 'Encerrada';
    locacoes[index].dataEntrega = dataDevolucao; // Define/atualiza a data fim do ciclo

    salvarDadosLocal();
    fecharModalEncerramento();
    renderizarTabela();
    mostrarToast(`Contrato de "${locacao.equipamento}" encerrado com sucesso!`);
}

// ==========================================
// 4. FUNCIONALIDADES EXTRAS E HISTÓRICO
// ==========================================

// --- HISTÓRICO LÓGICA ---
function parseMoedaLocal(str) {
    if (!str) return 0;
    // R$ 1.500,00 -> 1500.00
    let s = str.replace(/[^\d,-]/g, '').replace(',', '.');
    return parseFloat(s) || 0;
}

function formatarReal(num) {
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function exibirHistorico(equipamentoNome) {
    const historico = locacoes.filter(l => l.equipamento.toLowerCase() === equipamentoNome.toLowerCase());
    const tbody = document.getElementById('corpoTabelaHistorico');
    tbody.innerHTML = '';
    
    let totalAcumulado = 0;
    
    historico.forEach(loc => {
        // Custo do ciclo agora é EXATAMENTE o valor base daquele contrato (sem prol-rata de dias)
        let custoCiclo = parseMoedaLocal(loc.valorUnitario);
        
        // Somatório direto dos Valores Base de cada linha do histórico
        totalAcumulado += custoCiclo;
        
        const dataRet = formatarDataBR(loc.dataRetirada);
        const dataEnt = loc.dataEntrega ? formatarDataBR(loc.dataEntrega) : '<span style="color:#10b981;font-weight:600;">Hoje</span>';
        
        // LÓGICA DO PRAZO (Diferença em dias)
        let prazoStr = '';
        if (loc.dataRetirada) {
            // Conversão segura prevenindo problema de timezone (UTC vs Local)
            const [ano1, mes1, dia1] = loc.dataRetirada.split('-');
            const d1 = new Date(ano1, mes1 - 1, dia1);
            d1.setHours(0,0,0,0);
            
            let d2 = new Date(); // Usar hoje como padrão (ativo)
            d2.setHours(0,0,0,0);
            let isAtivo = true;
            
            if (loc.dataEntrega) {
                const [ano2, mes2, dia2] = loc.dataEntrega.split('-');
                d2 = new Date(ano2, mes2 - 1, dia2);
                d2.setHours(0,0,0,0);
                isAtivo = false;
            }
            
            // Subtração matemática de tempo (em ms) convertido para dias
            let diffDays = Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24));
            if (diffDays < 0) diffDays = 0; // Proteção contra datas invertidas fallback
            
            if (isAtivo) {
                prazoStr = `Até o momento: ${diffDays} dias`;
            } else {
                prazoStr = `Prazo: ${diffDays} dias`;
            }
        }
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="padding: 12px; border-bottom: 1px solid rgba(255,255,255,0.03); color: #e2e8f0;">
                ${dataRet} até ${dataEnt}<br>
                <span class="prazo-historico">${prazoStr}</span>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid rgba(255,255,255,0.03); color: #94a3b8;">${loc.obra}</td>
            <td style="padding: 12px; border-bottom: 1px solid rgba(255,255,255,0.03);">
                <span style="font-size: 12px; color: #94a3b8;">${loc.valorUnitario} / ${loc.tipoCobranca}</span><br>
                <span style="display: block; margin-top: 4px; color: #f8fafc; font-weight: bold;">Total: ${formatarReal(custoCiclo)}</span>
            </td>
        `;
        tbody.appendChild(tr);
    });
    
    document.getElementById('historicoNomeEquipamento').textContent = equipamentoNome;
    document.getElementById('historicoTotalAcumulado').textContent = formatarReal(totalAcumulado);
    
    document.getElementById('modalOverlayHistorico').style.display = 'flex';
    setTimeout(() => {
        document.getElementById('modalOverlayHistorico').classList.add('active');
    }, 10);
}

function fecharModalHistorico() {
    document.getElementById('modalOverlayHistorico').classList.remove('active');
    setTimeout(() => {
        document.getElementById('modalOverlayHistorico').style.display = 'none';
    }, 300);
}

// Busca e Filtro: lê tanto o texto quanto o select de status
function filtrarTabela() {
    const termo = document.getElementById('inputBusca').value.toLowerCase();
    renderizarTabela(termo);
}

// Utilitário de Data (YYYY-MM-DD para DD/MM/YYYY)
function formatarDataBR(dataIso) {
    if (!dataIso) return '';
    const partes = dataIso.split('-');
    if (partes.length !== 3) return dataIso;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

// --- GERAÇÃO DE RELATÓRIO PDF (DARK MODE + CHART.JS) ---
let chartInstancia = null;

function parseValorGrafico(stringValor) {
    if (!stringValor) return 0;
    // Remove tudo que não for dígito ou vírgula
    const limpo = stringValor.replace(/[^\d,]/g, '');
    const convertido = limpo.replace(',', '.');
    return parseFloat(convertido) || 0;
}

function prepararGrafico() {
    const ctx = document.getElementById('graficoRelatorio').getContext('2d');
    
    if (chartInstancia) {
        chartInstancia.destroy();
    }

    // Filtra locações Ativas
    const locacoesAtivas = locacoes.filter(loc => loc.status === 'Ativa');
    
    // Agrupa valor por Obra
    const valoresPorObra = {};
    locacoesAtivas.forEach(loc => {
        const obra = loc.obra || 'Não Especificada';
        const valor = parseValorGrafico(loc.valorUnitario);
        if (!valoresPorObra[obra]) valoresPorObra[obra] = 0;
        valoresPorObra[obra] += valor;
    });

    const labelsObra = Object.keys(valoresPorObra);
    const dataValores = Object.values(valoresPorObra);

    // Cores que casam com o Dark Mode (#0f172a / #1e293b base)
    const paletaDark = [
        '#3b82f6', // Azul neon
        '#10b981', // Verde esmeralda
        '#8b5cf6', // Roxo indigo
        '#f97316', // Laranja vibrante
        '#ef4444', // Vermelho Rose
        '#06b6d4'  // Cyan
    ];

    chartInstancia = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labelsObra,
            datasets: [{
                data: dataValores,
                backgroundColor: paletaDark,
                borderColor: '#0f172a',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        color: '#f8fafc', // Texto legível no print dark
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

function gerarRelatorioPDF() {
    // 1. Preparar o Gráfico de Distribuição
    prepararGrafico();

    // 2. Alimentar Ficha com Emissão Atual para o Relatório PDF
    const elData = document.getElementById('dataEmissaoPdf');
    if (elData) {
        const agora = new Date();
        const dataStr = agora.toLocaleDateString('pt-BR');
        const horaStr = agora.toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'});
        elData.textContent = `Emissão: ${dataStr} às ${horaStr} - Documento Oficial Digital`;
    }
    
    // 3. Expandir temporariamente todo o histórico de Acordeon (Remove 'display: none')
    const linhasHistorico = document.querySelectorAll('.linha-historico');
    linhasHistorico.forEach(linha => {
        linha.classList.add('visivel');
    });

    // 4. Aguardar o término do draw() nativo do browser e ChartJS
    setTimeout(() => {
        window.print();
    }, 800);
}

// 5. Escuta de Encerramento (Fallback do timeout reativo)
window.onafterprint = () => {
    // Retração da visualização Pós-Impressão
    const linhasHistorico = document.querySelectorAll('.linha-historico');
    linhasHistorico.forEach(linha => {
        linha.classList.remove('visivel');
    });
    
    // Destrói o canvas para não pesar a RAM da aba
    if (chartInstancia) {
        chartInstancia.destroy();
        chartInstancia = null;
    }
};




// Utilitário para Cabeçalho
function exibirDataAtual() {
    const spanData = document.getElementById('dataAtualHeader');
    if (!spanData) return;
    
    const hoje = new Date();
    const opcoes = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    let dataFormatada = hoje.toLocaleDateString('pt-BR', opcoes);
    
    // Deixar primeira letra do dia da semana maiúscula
    dataFormatada = dataFormatada.charAt(0).toUpperCase() + dataFormatada.slice(1);
    
    spanData.textContent = dataFormatada;
}
