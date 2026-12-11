import React, { useEffect, useState } from 'react';
import { APP_NAME, APP_VERSION } from '../constants';
import AppPageLayout from './layout/AppPageLayout';
import {
  AppShellPreview,
  ConfigScreenPreview,
  DashboardScreenPreview,
  EmployeesScreenPreview,
  LoginScreenPreview,
  ProfileMenuPreview,
  TravelsScreenPreview,
} from './ManualScreenPreviews';
import './Manual.css';

type ManualSection = {
  id: string;
  title: string;
  content: React.ReactNode;
};

type RequiredRow = {
  campo: string;
  obrigatorio: 'sim' | 'nao' | 'condicional';
  observacao?: string;
};

const ManualRequiredTable: React.FC<{ rows: RequiredRow[] }> = ({ rows }) => (
  <table className="manual-required-table">
    <thead>
      <tr>
        <th>Campo</th>
        <th>Obrigatório</th>
        <th>Observação</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.campo}>
          <td>{row.campo}</td>
          <td>
            <span className={`manual-req-badge manual-req-badge--${row.obrigatorio}`}>
              {row.obrigatorio === 'sim' && 'Sim'}
              {row.obrigatorio === 'nao' && 'Não'}
              {row.obrigatorio === 'condicional' && 'Condicional'}
            </span>
          </td>
          <td>{row.observacao || '—'}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const SECTIONS: ManualSection[] = [
  {
    id: 'introducao',
    title: 'Introdução',
    content: (
      <>
        <p>
          O <strong>{APP_NAME}</strong> centraliza viagens, despesas, funcionários, veículos e
          relatórios. Use o índice à esquerda para navegar — o manual fica no navegador, sem PDF.
        </p>
        <p>
          As ilustrações abaixo representam as telas do sistema para facilitar o reconhecimento
          visual de cada área.
        </p>
      </>
    ),
  },
  {
    id: 'acesso',
    title: 'Acesso e login',
    content: (
      <>
        <ol>
          <li>Acesse o endereço do sistema (ex.: <code>/ControleViagens</code>).</li>
          <li>Informe <strong>usuário ou e-mail</strong> e <strong>senha</strong>.</li>
          <li>Clique em <strong>Entrar</strong>.</li>
        </ol>
        <LoginScreenPreview />
      </>
    ),
  },
  {
    id: 'menu',
    title: 'Menu lateral',
    content: (
      <>
        <p>
          Após o login, clique em <strong>MENU</strong> no topo. O item <strong>Manual</strong> abre
          esta página a qualquer momento.
        </p>
        <AppShellPreview caption="Exemplo do layout: cabeçalho, menu à esquerda e conteúdo principal.">
          <div className="manual-inline-hint">Área de trabalho da tela selecionada</div>
        </AppShellPreview>
        <ProfileMenuPreview />
        <ul>
          <li><strong>Dashboard</strong>, <strong>Viagens</strong>, <strong>Funcionários</strong>, <strong>Veículos</strong></li>
          <li><strong>Usuários</strong> e <strong>Permissões</strong> (administradores)</li>
          <li><strong>Novidades</strong>, <strong>Configurações</strong> e <strong>Logout</strong></li>
        </ul>
      </>
    ),
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    content: (
      <>
        <p>Visão geral com indicadores e gráficos. Altere o tipo de gráfico quando disponível.</p>
        <DashboardScreenPreview />
      </>
    ),
  },
  {
    id: 'campos-obrigatorios',
    title: 'Campos obrigatórios',
    content: (
      <>
        <p>
          Campos marcados com <span className="manual-req-badge manual-req-badge--sim">Sim</span> devem ser
          preenchidos para salvar. <span className="manual-req-badge manual-req-badge--condicional">Condicional</span>{' '}
          depende do seu perfil ou da situação.
        </p>
        <h3 className="manual-subheading">Resumo por módulo</h3>
        <ul className="manual-required-summary">
          <li><a href="#viagens">Viagens</a> — destino, período, adiantamento e funcionário (quando aplicável)</li>
          <li><a href="#funcionarios">Funcionários</a> — nome, CPF e dados bancários</li>
          <li><a href="#veiculos">Veículos</a> — modelo, marca, ano e placa</li>
          <li><a href="#usuarios">Usuários</a> — usuário, e-mail, grupo e senha (na criação)</li>
        </ul>
      </>
    ),
  },
  {
    id: 'viagens',
    title: 'Viagens',
    content: (
      <>
        <ol>
          <li>Menu <strong>Viagens</strong>.</li>
          <li>Filtros por veículo, destino e datas → <strong>Buscar</strong>.</li>
          <li>Cadastre viagem, gastos e gere relatórios na tela de detalhes.</li>
        </ol>
        <h3 className="manual-subheading">Cadastro da viagem</h3>
        <ManualRequiredTable
          rows={[
            { campo: 'Destino', obrigatorio: 'sim' },
            { campo: 'Período (data início)', obrigatorio: 'sim' },
            { campo: 'Período (data fim)', obrigatorio: 'sim', observacao: 'Deve ser igual ou posterior à data de início' },
            { campo: 'Adiantamento', obrigatorio: 'sim', observacao: 'Valor em centavos no formato do sistema (ex.: 11000 = R$ 110,00)' },
            { campo: 'Funcionário', obrigatorio: 'condicional', observacao: 'Obrigatório se você pode escolher entre vários funcionários; caso contrário o sistema usa o funcionário vinculado ao seu usuário' },
            { campo: 'Veículo', obrigatorio: 'nao', observacao: 'Opcional — recomendado para filtros e relatórios' },
          ]}
        />
        <h3 className="manual-subheading">Inclusão de gastos (na viagem)</h3>
        <ManualRequiredTable
          rows={[
            { campo: 'Data do gasto', obrigatorio: 'sim', observacao: 'Entre as datas da viagem' },
            { campo: 'Descrição', obrigatorio: 'sim' },
            { campo: 'Valor', obrigatorio: 'sim' },
            { campo: 'Tipo de documento', obrigatorio: 'sim', observacao: 'Conforme opções configuradas' },
          ]}
        />
        <TravelsScreenPreview />
      </>
    ),
  },
  {
    id: 'funcionarios',
    title: 'Funcionários',
    content: (
      <>
        <p>Cadastro de colaboradores com dados bancários e vínculo ao usuário do sistema.</p>
        <ManualRequiredTable
          rows={[
            { campo: 'Nome', obrigatorio: 'sim' },
            { campo: 'CPF', obrigatorio: 'sim' },
            { campo: 'Banco', obrigatorio: 'sim' },
            { campo: 'Agência', obrigatorio: 'sim' },
            { campo: 'Conta corrente', obrigatorio: 'sim' },
            { campo: 'Chave PIX', obrigatorio: 'nao' },
            { campo: 'Vincular a usuário', obrigatorio: 'condicional', observacao: 'Obrigatório para administradores ao cadastrar/editar' },
            { campo: 'Supervisor de Viagens', obrigatorio: 'nao', observacao: 'Visível apenas para administradores. Marque para que este funcionário possa aprovar viagens quando o fluxo de aprovação estiver habilitado.' },
          ]}
        />
        <p>
          <strong>Supervisor de Viagens:</strong> quando o <em>Fluxo de Aprovação de Viagens</em> está ativado em{' '}
          <strong>Configurações Gerais</strong>, funcionários marcados como supervisor são os responsáveis por aprovar
          ou recusar as viagens na tela <strong>Aprovações Pendentes</strong>. Cada supervisor pode ver e agir sobre
          todas as viagens com status <em>Pendente</em>.
        </p>
        <EmployeesScreenPreview />
      </>
    ),
  },
  {
    id: 'veiculos',
    title: 'Veículos',
    content: (
      <>
        <p>Cadastre a frota utilizada nas viagens. Os veículos aparecem nos filtros e no formulário de viagens.</p>
        <ManualRequiredTable
          rows={[
            { campo: 'Modelo', obrigatorio: 'sim' },
            { campo: 'Marca', obrigatorio: 'sim' },
            { campo: 'Ano', obrigatorio: 'sim' },
            { campo: 'Placa', obrigatorio: 'sim' },
            { campo: 'Cor', obrigatorio: 'nao' },
          ]}
        />
      </>
    ),
  },
  {
    id: 'usuarios',
    title: 'Usuários e permissões',
    content: (
      <>
        <p><strong>Usuários</strong>: contas, grupos, licenças e dados da empresa nos relatórios.</p>
        <h3 className="manual-subheading">Novo usuário / edição</h3>
        <ManualRequiredTable
          rows={[
            { campo: 'Nome de usuário', obrigatorio: 'sim' },
            { campo: 'E-mail', obrigatorio: 'sim' },
            { campo: 'Senha', obrigatorio: 'condicional', observacao: 'Obrigatória apenas ao criar; na edição pode ficar em branco para manter a atual' },
            { campo: 'Grupo de permissão', obrigatorio: 'sim' },
          ]}
        />
        <p><strong>Permissões</strong>: define o que cada grupo pode fazer no sistema.</p>
        <p><strong>Minha conta → Editar usuário</strong> abre seu próprio cadastro.</p>
      </>
    ),
  },
  {
    id: 'configuracoes',
    title: 'Configurações',
    content: (
      <>
        <p>Banner, logos, cores, título de relatórios e tempo de logout por inatividade.</p>
        <ConfigScreenPreview />
      </>
    ),
  },
  {
    id: 'conta',
    title: 'Minha conta e senha',
    content: (
      <>
        <ul>
          <li><strong>Foto</strong> — menu Minha conta.</li>
          <li><strong>Editar usuário</strong> — seu cadastro.</li>
          <li><strong>Trocar senha</strong> — senha atual e nova.</li>
        </ul>
        <ProfileMenuPreview />
      </>
    ),
  },
  {
    id: 'duvidas',
    title: 'Dúvidas frequentes',
    content: (
      <dl className="manual-faq">
        <dt>A sessão encerrou sozinha?</dt>
        <dd>Logout por inatividade. Faça login novamente.</dd>
        <dt>Não vejo um item no menu?</dt>
        <dd>Seu grupo pode não ter permissão. Fale com o administrador.</dd>
        <dt>Onde vejo atualizações?</dt>
        <dd>Menu <strong>Novidades</strong> — versão {APP_VERSION}.</dd>
      </dl>
    ),
  },
];

const Manual: React.FC = () => {
  const [activeId, setActiveId] = useState('introducao');
  const [search, setSearch] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SECTIONS.map((s) => [s.id, true])),
  );

  const filteredSections = SECTIONS.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => (a.boundingClientRect.top ?? 0) - (b.boundingClientRect.top ?? 0));
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-10% 0px -50% 0px', threshold: 0 },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const scrollTo = (id: string) => {
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <AppPageLayout title="Manual do Usuário" className="manual-container">
      <p className="manual-intro">
        {APP_NAME} · versão {APP_VERSION} — guia navegável com exemplos visuais das telas.
      </p>

      <div className="manual-search-bar">
        <label htmlFor="manual-search">Buscar no manual</label>
        <input
          id="manual-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ex.: viagens, relatório, permissões..."
        />
      </div>

      <div className="manual-layout">
        <nav className="manual-nav" aria-label="Índice do manual">
          <p className="manual-nav-title">Índice</p>
          <ul>
            {filteredSections.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={activeId === s.id ? 'is-active' : ''}
                  onClick={() => scrollTo(s.id)}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="manual-content">
          {filteredSections.map((s) => (
            <section key={s.id} id={s.id} className="manual-section manual-accordion">
              <button type="button" className="manual-accordion-trigger" onClick={() => toggleSection(s.id)}>
                <h2>{s.title}</h2>
                <span aria-hidden>{openSections[s.id] ? '−' : '+'}</span>
              </button>
              {openSections[s.id] && <div className="manual-section-body">{s.content}</div>}
            </section>
          ))}
        </main>
      </div>
    </AppPageLayout>
  );
};

export default Manual;
