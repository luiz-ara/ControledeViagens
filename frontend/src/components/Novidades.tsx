import React from 'react';
import { APP_VERSION } from '../constants';
import './Novidades.css';
import AppPageLayout from './layout/AppPageLayout';

const Novidades: React.FC = () => {
  const updates = [
    {
      version: '1.0.1.10',
      date: '22/12/2026',
      description:
        'Relatórios de viagens: filtros no próprio modal (funcionário, veículo, status, destino e período) e quatro relatórios novos em Excel: gastos por funcionário, por tipo de documento, por mês e detalhados.',
    },
    {
      version: '1.0.1.9',
      date: '21/12/2026',
      description:
        'PDFs abertos em nova guia voltam a poder ser baixados e impressos pelo visualizador do Chrome (antes dava "Verifique a ligação à Internet").',
    },
    {
      version: '1.0.1.8',
      date: '21/12/2026',
      description:
        'Revisão de permissões e segurança: o status da viagem só muda pela aprovação, ninguém aprova a própria viagem, o funcionário não consegue se tornar supervisor nem ver dados bancários de colegas, e só quem tem permissão quita reembolsos. Novas permissões: travels:approve, reimbursements:pay, employees:read_all e employees:read_own. As telas de Usuários, Papéis e Auditoria passam a respeitar as permissões configuradas.',
    },
    {
      version: '1.0.1.7',
      date: '21/12/2026',
      description:
        'Responsividade revisada em todas as telas: Usuários e Novidades ocupam toda a largura; Pesquisar e Limpar lado a lado nos filtros; no celular, o botão "+ Novo" volta a flutuar no rodapé sem cobrir o título, o filtro de período do Painel rola na horizontal e as listas abrem em cartões por padrão.',
    },
    {
      version: '1.0.1.6',
      date: '21/12/2026',
      description:
        'Painel Geral: o card e o alerta de "Aguardando Aprovação" só aparecem quando a aprovação de viagens está ativa nas Configurações.',
    },
    {
      version: '1.0.1.5',
      date: '18/12/2026',
      description:
        'Correção visual no bloco Reembolsos Extras Vinculados do Editar Viagem: removida a faixa de fundo desalinhada atrás dos campos.'
    },
    {
      version: '1.0.1.4',
      date: '18/12/2026',
      description:
        'Ao cadastrar uma nova viagem, a tela Editar Viagem abre automaticamente para o lançamento dos gastos, sem precisar localizar a viagem na lista; aviso no cadastro explicando o fluxo.'
    },
    {
      version: '1.0.1.3',
      date: '18/12/2026',
      description:
        'Painel Geral renovado: filtro de período (este mês, 3 meses, 12 meses, este ano, tudo ou personalizado), indicadores com variação em relação ao período anterior e mini-gráfico de tendência, cards clicáveis que abrem as viagens já filtradas, novo card "Aguardando Aprovação", bloco de Atenção (gastos sem comprovante, reembolsos pendentes há mais de 30 dias e aprovações paradas), gráfico mensal em destaque com meses/ano corretos, rosca com total no centro e carregamento animado; botões padronizados em todo o sistema (principal, secundário, discreto e perigo), indicador de carregamento e bloqueio de clique duplo ao salvar viagens e gerar relatórios, confirmação ao excluir gastos, anexos e tipos de documento, e botão flutuante "+ Nova Viagem" no celular.'
    },
    {
      version: '1.0.1.2',
      date: '18/12/2026',
      description:
        'Seletor de temas no cabeçalho (ícone de paleta) com 5 opções: Clean Corporativo (novo padrão), Azul Executivo, Claro Clássico, Escuro e Grafite, com gráficos do Painel Geral acompanhando as cores do tema; correção da geração de PDFs de prestação de contas (erro 500); reforço de segurança da sessão (tokens de acesso mantidos apenas em cookies protegidos, logout encerrando a sessão no servidor e política de segurança de conteúdo).'
    },
    {
      version: '1.0.1.1',
      date: '11/12/2026',
      description:
        'Nova tela de login modernizada e correção visual dos campos de acesso; modernização global de layout, cabeçalho, KPIs, filtros em grid e modais adaptativos; responsividade completa para celular, tablet e desktop com correção de rolagem em tabelas; conta-corrente de Reembolsos Extras (card "A Reembolsar", lançamentos vinculados ou avulsos e exibição nos relatórios PDF/Excel); relatórios respeitando exclusivamente as viagens marcadas na tabela; isolamento da validação de gastos no modal Editar Viagem, valor padrão R$ 0,00 no Adiantamento e ordenação por Data na tabela de gastos e relatórios; pacote completo de reforço de segurança (proteção contra vazamento de tokens em auditoria/configurações, proteção de uploads, rate limiting e headers de segurança).'
    },
    {
      version: '1.0.1.0',
      date: '10/07/2026',
      description:
        'Fluxo de aprovação de viagens parametrizado (pode ser ativado ou desativado nas Configurações Gerais do sistema); envio automático de notificações por e-mail para gestores sobre novas solicitações de viagens pendentes; painel de Aprovações Pendentes dedicado para gestores na tela de viagens; exibição simultânea de 4 gráficos detalhados no Dashboard (Gastos Mensais, Status das Viagens, Gastos por Tipo de Comprovante e Top 5 Destinos com Maiores Custos).'
    },
    {
      version: '1.0.0.18',
      date: '21/05/2026',
      description:
        'Toasts corrigidos no canto inferior direito sem sobreposição; formulário de gastos com tipo de documento e anexo na mesma linha, remoção de anexo antes de salvar e botão Editar em gastos já incluídos; PDF de prestação de contas com logo da empresa, coluna Valor alinhada e layout alinhado ao relatório individual; tela de viagens mais larga com período completo via tooltip e valores R$ apenas no cabeçalho da tabela.'
    },
    {
      version: '1.0.0.17',
      date: '20/05/2026',
      description:
        'Refinamentos de testes: botões Relatórios e Nova viagem com altura idêntica; modais de viagem padronizados em grid; relatórios com layout completo, Relatório Total restaurado e exportações em Excel; PDFs abrem em nova guia; usuários com modal de criação/edição; permissões agrupadas por módulo com marcar todos; auditoria com escolha de formato (XLSX/CSV/PDF) e opção de detalhes; licença com chave horizontal; configuração sem botão extra de timeout; SMTP com campo Nome do remetente ampliado; novidades atualizadas.'
    },
    {
      version: '1.0.0.16',
      date: '19/05/2026',
      description:
        'Pacote de melhorias de UI/UX: dashboard com KPIs e gráficos mais limpos; viagens com botões Relatórios/Nova viagem alinhados, filtros corrigidos, grid no modal de edição e seleção de viagens para prestação de contas em PDF; novos relatórios por cidade e veículo; modal de veículos em grid 3 colunas; usuários com filtros e botão Novo usuário; grupos de permissão com rodapé fixo sem sobreposição; auditoria com exportação CSV/PDF respeitando filtros; configuração com abas integradas e SMTP em grid; manual com busca e accordions; toasts empilhados com animação; diff visual de despesas na auditoria; correção da coluna Status em veículos/funcionários.'
    },
    {
      version: '1.0.0.15',
      date: '18/05/2026',
      description:
        'Manual do usuário no menu lateral (rota /manual); remoção do login com Google (acesso apenas por usuário e senha); correção dos botões Editar e Excluir nas tabelas; ajustes no menu lateral (ícones, rolagem e Configurações); melhorias na tela de login (rodapé com versão e desenvolvedor, legibilidade no tema escuro); correção do atalho "Editar usuário" no perfil.'
    },
    {
      version: '1.0.0.14',
      date: '18/05/2026',
      description:
        'Adicionado manual de usuário, corrigido icones do menu e barra de rolagem no menu lateral, retirada do login via google.'
    },
    {
      version: '1.0.0.13',
      date: '15/05/2026',
      description:
        'Tema escuro aplicado de forma consistente em todas as telas; correção de legibilidade nas tabelas (texto visível nas linhas claras); no perfil, "Editar usuário" abre diretamente o cadastro do usuário logado.'
    },
    {
      version: '1.0.0.12',
      date: '27/12/2025',
      description: 'Correção do timeout de logout: agora funciona corretamente com o tempo configurado e permite configurar até 60 minutos ou mais (sem limite máximo)'
    },
    {
      version: '1.0.0.11',
      date: '19/12/2025',
      description: 'Correção do banner: ajustado redimensionamento para evitar corte da parte superior do cabeçalho'
    },
    {
      version: '1.0.0.10',
      date: '19/12/2025',
      description: 'Correção do timeout: estava derrubando o acesso ao sistema após x segundos de inatividade'
    },
    {
      version: '1.0.0.9',
      date: '28/10/2025',
      description: 'Correção do banner: ajustado redimensionamento para evitar corte da parte superior do cabeçalho'
    },
    {
      version: '1.0.0.8',
      date: '28/10/2025',
      description: 'Correção de layout: ajustado posicionamento do menu lateral para não sobrepor o cabeçalho e botão menu'
    },
    {
      version: '1.0.0.7',
      date: '28/10/2025',
      description: 'Melhorias de usabilidade: adicionada barra de rolagem no menu lateral para telas pequenas e timeout de logout configurável nas configurações'
    },
    {
      version: '1.0.0.6',
      date: '28/10/2025',
      description: 'Melhorias de segurança: impedido alteração de funcionário em viagens existentes e adicionado logout automático após x segundos de inatividade'
    },
    {
      version: '1.0.0.5',
      date: '28/10/2025',
      description: 'Adicionada paginação e filtros (veículo, destino, início e fim) em Viagens'
    },
    {
      version: '1.0.0.4',
      date: '27/01/2025',
      description: 'Alterada a ordem dos botões do menu lateral'
    },
    {
      version: '1.0.0.3',
      date: '27/01/2025',
      description: 'Correção da nomenclatura do arquivo ao gerar relatório'
    },
    {
      version: '1.0.0.2',
      date: '27/01/2025',
      description: 'Adicionada opção de trocar senha e exibição correta do tema'
    },
    {
      version: '1.0.0.1',
      date: '27/01/2025',
      description: 'Versão inicial do sistema'
    }
  ];

  return (
    <AppPageLayout title="Novidades" className="novidades-container">
      <p className="app-page-section-subtitle">Versão atual: {APP_VERSION}</p>

      <div className="updates-list">
        {updates.map((update, index) => (
          <div key={index} className="update-card">
            <div className="update-version">
              <span className="version-badge">v{update.version}</span>
              <span className="update-date">{update.date}</span>
              <span className="update-description">{update.description}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="novidades-footer">
        <p>Mantenha-se atualizado para aproveitar todas as melhorias e correções!</p>
      </div>
    </AppPageLayout>
  );
};

export default Novidades;
