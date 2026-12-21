import { getAuthToken } from '../utils/authSession';
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { getErrorMessage } from '../types/axios-error';
import { useToast } from './Toast';
import FormModal from './FormModal';
import ActiveToggle from './ActiveToggle';
import AppPageLayout from './layout/AppPageLayout';
import './VehicleManagement.css';
import { hasPermission } from '../utils/permissions';

interface Vehicle {
  id?: number;
  model: string;
  brand: string;
  year: number;
  color?: string;
  plate: string;
  isActive?: boolean;
  IsActive?: boolean;
}

const isRecordActive = (item: { isActive?: boolean; IsActive?: boolean }) =>
  item.isActive ?? item.IsActive ?? true;

const VehicleManagement: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [current, setCurrent] = useState<Vehicle>({
    model: '',
    brand: '',
    year: new Date().getFullYear(),
    color: '',
    plate: '',
    isActive: true,
  });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isAddingVehicle, setIsAddingVehicle] = useState<boolean>(false);
  const [viewFormat, setViewFormat] = useState<'table' | 'cards'>(() => {
    try {
      return (localStorage.getItem('vehicles_view_format') as 'table' | 'cards') || (window.innerWidth <= 640 ? 'cards' : 'table');
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('vehicles_view_format', viewFormat);
    } catch {}
  }, [viewFormat]);
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const token = getAuthToken();
  const toast = useToast();

  const canCreate = hasPermission('vehicles:create');
  const canUpdate = hasPermission('vehicles:update');
  const canDelete = hasPermission('vehicles:delete');
  const canRead = hasPermission('vehicles:read');

  useEffect(() => {
    fetchVehicles();
  }, []);

  const fetchVehicles = async () => {
    if (!token) return;
    try {
      const res = await axios.get<Vehicle[]>(API_ENDPOINTS.vehicles, { headers: { Authorization: `Bearer ${token}` } });
      setVehicles(res.data);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Erro ao carregar veículos');
      setError(msg);
      toast.show(msg, 'error');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'isActive') {
      setCurrent({ ...current, isActive: value === 'true' });
      return;
    }
    setCurrent({ ...current, [name]: name === 'year' ? parseInt(value, 10) || 0 : value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    if (!token) return;
    try {
      if (editingId) {
        await axios.put(
          `${API_ENDPOINTS.vehicles}/${editingId}`,
          { ...current, id: editingId, isActive: current.isActive !== false },
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setMessage('Veículo atualizado com sucesso!');
        toast.show('Veículo atualizado com sucesso!', 'success');
      } else {
        await axios.post(
          API_ENDPOINTS.vehicles,
          { ...current, isActive: current.isActive !== false },
          { headers: { Authorization: `Bearer ${token}` } },
        );
        setMessage('Veículo criado com sucesso!');
        toast.show('Veículo criado com sucesso!', 'success');
      }
      setEditingId(null);
      setIsAddingVehicle(false);
      setCurrent({ model: '', brand: '', year: new Date().getFullYear(), color: '', plate: '', isActive: true });
      fetchVehicles();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Erro ao salvar veículo');
      setError(msg);
      toast.show(msg, 'error');
    }
  };

  const onEdit = (v: Vehicle) => {
    setEditingId(v.id || null);
    setIsAddingVehicle(true);
    setCurrent({
      model: v.model,
      brand: v.brand,
      year: v.year,
      color: v.color || '',
      plate: v.plate,
      isActive: isRecordActive(v),
    });
  };

  const startCreateVehicle = () => {
    setEditingId(null);
    setCurrent({ model: '', brand: '', year: new Date().getFullYear(), color: '', plate: '', isActive: true });
    setIsAddingVehicle(true);
    setMessage('');
    setError('');
  };

  const cancelVehicleForm = () => {
    setEditingId(null);
    setCurrent({ model: '', brand: '', year: new Date().getFullYear(), color: '', plate: '', isActive: true });
    setIsAddingVehicle(false);
  };

  const handleSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearchTerm(searchInput.trim().toLowerCase());
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchTerm('');
  };

  const toggleActive = async (vehicle: Vehicle) => {
    if (!vehicle.id || !token || !canUpdate) return;
    const nextActive = !isRecordActive(vehicle);
    try {
      await axios.patch(
        `${API_ENDPOINTS.vehicles}/${vehicle.id}/toggle-active`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.show(`Veículo ${nextActive ? 'ativado' : 'desativado'} com sucesso!`, 'success');
      fetchVehicles();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Erro ao alterar status do veículo');
      toast.show(msg, 'error');
    }
  };

  const onDelete = async (id?: number) => {
    if (!id || !token) return;
    if (!window.confirm('Excluir este veículo?')) return;
    try {
      await axios.delete(`${API_ENDPOINTS.vehicles}/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      setMessage('Veículo excluído!');
      toast.show('Veículo excluído!', 'success');
      fetchVehicles();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Erro ao excluir veículo');
      setError(msg);
      toast.show(msg, 'error');
    }
  };

  if (!canRead) return <div className="container"><p className="error-message">Sem permissão para visualizar veículos.</p></div>;

  const filteredVehicles = vehicles.filter((vehicle) => {
    if (!searchTerm) return true;
    const searchable = [
      vehicle.model,
      vehicle.brand,
      vehicle.year?.toString(),
      vehicle.color || '',
      vehicle.plate
    ].join(' ').toLowerCase();
    return searchable.includes(searchTerm);
  });

  return (
    <AppPageLayout
      title="Veículos"
      className="vehicle-page"
      primaryAction={{
        label: 'Novo Veículo',
        onClick: startCreateVehicle,
        visible: canCreate && !isAddingVehicle,
      }}
    >
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      <form className="filters-row travel-filters-bar vehicle-filters-bar" onSubmit={handleSearch}>
        <div className="form-group filter-field vehicle-search-field">
          <label htmlFor="vehicle-search">Pesquisar veículo</label>
          <input
            id="vehicle-search"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Modelo, marca, placa, cor ou ano"
          />
        </div>
        <div className="form-group filter-actions vehicle-filter-actions">
          <label className="filter-action-label" aria-hidden="true">Ações</label>
          <div className="filter-action-buttons">
            <button type="submit" className="btn btn-primary">Pesquisar</button>
            <button type="button" className="btn btn-secondary" onClick={clearSearch}>
              Limpar
            </button>
          </div>
        </div>
        <div className="pending-format-selector" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginLeft: 'auto', alignSelf: 'flex-end' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted, #6c757d)', fontWeight: 'bold' }}>Visualizar como:</span>
          <button
            type="button"
            onClick={() => setViewFormat('cards')}
            className={`btn ${viewFormat === 'cards' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewFormat('table')}
            className={`btn ${viewFormat === 'table' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            Tabela
          </button>
        </div>
      </form>

      {viewFormat === 'table' ? (
        <table className="data-table veiculo">
          <thead>
            <tr>
              <th>Marca</th>
              <th>Modelo</th>
              <th>Cor</th>
              <th>Ano</th>
              <th>Placa</th>
              <th>Status</th>
              {(canUpdate || canDelete) && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {filteredVehicles.map(v => (
              <tr key={v.id} className="table-row">
                <td>{v.brand}</td>
                <td>{v.model}</td>
                <td>{v.color || '—'}</td>
                <td>{v.year}</td>
                <td>{v.plate}</td>
                <td>
                  <div className="status-cell-toggle">
                    {canUpdate ? (
                      <ActiveToggle
                        active={isRecordActive(v)}
                        onChange={() => toggleActive(v)}
                        compact
                        showLabel
                        ariaLabel={isRecordActive(v) ? 'Desativar veículo' : 'Ativar veículo'}
                      />
                    ) : (
                      <span
                        className={`entity-status-badge ${isRecordActive(v) ? 'entity-status-badge--active' : 'entity-status-badge--inactive'}`}
                      >
                        {isRecordActive(v) ? 'Ativo' : 'Inativo'}
                      </span>
                    )}
                  </div>
                </td>
                {(canUpdate || canDelete) && (
                  <td className="table-actions-cell">
                    <div className="table-row-actions">
                      {canUpdate && (
                        <button type="button" onClick={() => onEdit(v)} className="btn-edit" title="Editar" aria-label="Editar veículo">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" onClick={() => onDelete(v.id)} className="btn-delete" title="Excluir" aria-label="Excluir veículo">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                            <path d="M3 6h18"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                          </svg>
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        /* Versão Cards */
        <div className="cards-grid-layout">
          {filteredVehicles.map(v => (
            <div key={v.id} className="table-card">
              <div className="table-card-header">{v.brand} {v.model}</div>
              <div className="table-card-row">
                <span className="table-card-label">Marca:</span>
                <span className="table-card-value">{v.brand}</span>
              </div>
              <div className="table-card-row">
                <span className="table-card-label">Modelo:</span>
                <span className="table-card-value">{v.model}</span>
              </div>
              <div className="table-card-row">
                <span className="table-card-label">Cor:</span>
                <span className="table-card-value">{v.color || '—'}</span>
              </div>
              <div className="table-card-row">
                <span className="table-card-label">Ano:</span>
                <span className="table-card-value">{v.year}</span>
              </div>
              <div className="table-card-row">
                <span className="table-card-label">Placa:</span>
                <span className="table-card-value">{v.plate}</span>
              </div>
              <div className="table-card-row">
                <span className="table-card-label">Status:</span>
                <span className="table-card-value">
                  <span
                    className={`entity-status-badge ${isRecordActive(v) ? 'entity-status-badge--active' : 'entity-status-badge--inactive'}`}
                  >
                    {isRecordActive(v) ? 'Ativo' : 'Inativo'}
                  </span>
                </span>
              </div>
              {(canUpdate || canDelete) && (
                <div className="table-card-actions">
                  {canUpdate && 
                  <button onClick={() => onEdit(v)} className="btn-edit" title="Editar">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>}
                  {canDelete && 
                  <button onClick={() => onDelete(v.id)} className="btn-delete" title="Excluir">
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 6h18"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    </svg>
                  </button>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {filteredVehicles.length === 0 && (
        <p className="empty-state-message">Nenhum veículo encontrado.</p>
      )}

      <FormModal
        isOpen={isAddingVehicle && (canCreate || !!editingId)}
        onClose={cancelVehicleForm}
        title={editingId ? 'Editar veículo' : 'Cadastrar novo veículo'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={cancelVehicleForm}>Cancelar</button>
            <button type="submit" form="vehicle-form-modal" className="btn btn-primary">
              {editingId ? 'Atualizar veículo' : 'Cadastrar veículo'}
            </button>
          </>
        }
      >
        <form id="vehicle-form-modal" onSubmit={handleSubmit} className="modal-form vehicle-form vehicle-form-grid">
          <div className="form-group">
            <label htmlFor="model">Modelo</label>
            <input id="model" name="model" value={current.model} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="brand">Marca</label>
            <input id="brand" name="brand" value={current.brand} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="year">Ano</label>
            <input id="year" name="year" type="number" value={current.year} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="color">Cor</label>
            <input id="color" name="color" value={current.color} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="plate">Placa</label>
            <input id="plate" name="plate" value={current.plate} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="vehicle-isActive">Status</label>
            <select
              id="vehicle-isActive"
              name="isActive"
              value={current.isActive === false ? 'false' : 'true'}
              onChange={handleChange}
            >
              <option value="true">Ativo</option>
              <option value="false">Inativo</option>
            </select>
          </div>
        </form>
      </FormModal>
    </AppPageLayout>
  );
};

export default VehicleManagement;
