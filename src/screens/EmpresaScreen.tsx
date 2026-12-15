import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Eye } from 'lucide-react';
import { atualizarEmpresa } from '../services/firestoreService.ts';
import {
  consultarCnpjBrasilApi,
  formatarCNPJ,
  soDigitos,
} from '../lib/cnpj.ts';
import { prepararLogo } from '../lib/logo.ts';
import {
  lerPreferenciaModeloRomaneio,
  salvarPreferenciaModeloRomaneio,
} from '../lib/modeloRomaneio.ts';
import { PreviewModeloModal } from '../components/PreviewModeloModal.tsx';
import { EquipesConvitesPanel } from './EquipesConvitesPanel.tsx';
import {
  MODELOS_ROMANEIO,
  formatarNomeProprio,
  type Empresa,
  type ModeloRomaneio,
} from '../types/models.ts';

export function EmpresaScreen({
  empresa,
  usuarioAtualUid,
  onEmpresaAtualizada,
}: {
  empresa: Empresa;
  usuarioAtualUid: string;
  onEmpresaAtualizada: (nova: Empresa) => void;
}) {
  const [nome, setNome] = useState(empresa.nome || '');
  const [razaoSocial, setRazaoSocial] = useState(empresa.razaoSocial || '');
  const [cnpj, setCnpj] = useState(
    empresa.cnpj ? formatarCNPJ(empresa.cnpj) : ''
  );
  const [ie, setIe] = useState(empresa.ie || '');
  const [endereco, setEndereco] = useState(empresa.endereco || '');
  const [cidade, setCidade] = useState(empresa.cidade || '');
  const [uf, setUf] = useState(empresa.uf || '');
  const [cep, setCep] = useState(empresa.cep || '');
  const [fone, setFone] = useState(empresa.fone || '');
  const [email, setEmail] = useState(empresa.email || '');
  const [logo, setLogo] = useState(empresa.logo || '');
  const [mostrarLogo, setMostrarLogo] = useState(empresa.mostrarLogo !== false);
  const [logoAlturaCm, setLogoAlturaCm] = useState(empresa.logoAlturaCm || 2.5);
  const [pixChave, setPixChave] = useState(empresa.pixChave || '');
  const [pixNome, setPixNome] = useState(empresa.pixNome || '');
  const [modeloRomaneio, setModeloRomaneio] = useState<ModeloRomaneio>(() =>
    lerPreferenciaModeloRomaneio(empresa)
  );
  const [mostrarPreviewModelo, setMostrarPreviewModelo] = useState(false);

  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [processandoLogo, setProcessandoLogo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const handleBuscarCnpj = async () => {
    setErro('');
    setBuscandoCnpj(true);
    try {
      const dados = await consultarCnpjBrasilApi(cnpj);
      setCnpj(formatarCNPJ(dados.cnpj));
      if (dados.razaoSocial) setRazaoSocial(dados.razaoSocial);
      if (dados.nomeFantasia) setNome(dados.nomeFantasia);
      if (dados.endereco) setEndereco(dados.endereco);
      if (dados.cidade) setCidade(dados.cidade);
      if (dados.uf) setUf(dados.uf);
      if (dados.cep) setCep(dados.cep);
      if (dados.fone) setFone(dados.fone);
      if (dados.email) setEmail(dados.email);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : 'Não foi possível buscar o CNPJ.'
      );
    } finally {
      setBuscandoCnpj(false);
    }
  };

  const handleUploadLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro('');
    setProcessandoLogo(true);
    try {
      const pngDataUrl = await prepararLogo(file);
      setLogo(pngDataUrl);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não foi possível identificar o logo nesta imagem.'
      );
    } finally {
      setProcessandoLogo(false);
      e.target.value = '';
    }
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (!nome.trim()) {
      setErro('Informe o nome fantasia da empresa.');
      return;
    }

    const alturaAjustada = Math.min(6, Math.max(0.5, Number(logoAlturaCm) || 2.5));
    const atualizacao: Omit<Empresa, 'id' | 'criadoEm'> = {
      nome: formatarNomeProprio(nome),
      razaoSocial: formatarNomeProprio(razaoSocial),
      cnpj: soDigitos(cnpj),
      ie: ie.trim(),
      endereco: formatarNomeProprio(endereco),
      cidade: formatarNomeProprio(cidade),
      uf: uf.trim().toUpperCase(),
      cep: cep.trim(),
      fone: fone.trim(),
      email: email.trim().toLowerCase(),
      logo,
      mostrarLogo,
      logoAlturaCm: alturaAjustada,
      pixChave: pixChave.trim(),
      pixNome: formatarNomeProprio(pixNome),
      modeloRomaneio,
    };

    setSalvando(true);
    try {
      await atualizarEmpresa(empresa.id, atualizacao);
      void salvarPreferenciaModeloRomaneio(empresa.id, modeloRomaneio, false);
      onEmpresaAtualizada({ ...empresa, ...atualizacao });
      setSucesso('Cadastro da empresa salvo com sucesso.');
    } catch {
      setErro('Não foi possível salvar os dados da empresa.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 border-b border-slate-200 pb-4">
          <h1 className="text-lg font-bold text-slate-900">
            Dados da Empresa e Logotipo
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Essas informações aparecem no cabeçalho dos pedidos e no PDF.
          </p>
        </div>

        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700">
                CNPJ
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={cnpj}
                  onChange={(e) => setCnpj(formatarCNPJ(e.target.value))}
                  placeholder="00.000.000/0000-00"
                  className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={buscandoCnpj}
                  onClick={handleBuscarCnpj}
                  className="min-h-[44px] rounded-lg border border-[#1E7B4A] bg-white px-3.5 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {buscandoCnpj ? 'Buscando...' : 'Buscar CNPJ'}
                </button>
              </div>
            </div>

            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-700">
                Nome fantasia (cabeçalho) *
              </span>
              <input
                type="text"
                autoCapitalize="words"
                required
                value={nome}
                onBlur={() => setNome((v) => formatarNomeProprio(v))}
                onChange={(e) => setNome(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Inscrição Estadual (IE)
              </span>
              <input
                type="text"
                value={ie}
                onChange={(e) => setIe(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Razão social
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={razaoSocial}
                onBlur={() => setRazaoSocial((v) => formatarNomeProprio(v))}
                onChange={(e) => setRazaoSocial(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Endereço
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={endereco}
                onBlur={() => setEndereco((v) => formatarNomeProprio(v))}
                onChange={(e) => setEndereco(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-700">
                Cidade
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={cidade}
                onBlur={() => setCidade((v) => formatarNomeProprio(v))}
                onChange={(e) => setCidade(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="block text-xs font-medium text-slate-700">
                UF
              </span>
              <input
                type="text"
                maxLength={2}
                value={uf}
                onChange={(e) => setUf(e.target.value.toUpperCase())}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                CEP
              </span>
              <input
                type="text"
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Telefone
              </span>
              <input
                type="text"
                value={fone}
                onChange={(e) => setFone(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                E-mail
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Chave PIX padrão (opcional)
              </span>
              <input
                type="text"
                value={pixChave}
                onChange={(e) => setPixChave(e.target.value)}
                placeholder="CNPJ, telefone, e-mail ou chave aleatória"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Nome do favorecido / titular do PIX (opcional)
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={pixNome}
                onBlur={() => setPixNome((v) => formatarNomeProprio(v))}
                onChange={(e) => setPixNome(e.target.value)}
                placeholder="Nome exibido ao cliente no pagamento PIX"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700">
                  Logo (PNG ou JPEG)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleUploadLogo}
                  className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#1E7B4A] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#17633b]"
                />
                {processandoLogo && (
                  <p className="mt-1 text-xs text-slate-500">
                    Processando logotipo...
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700">
                  Altura do logo (cm)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={6}
                  step={0.1}
                  value={logoAlturaCm}
                  onChange={(e) => setLogoAlturaCm(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4 flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={mostrarLogo}
                    onChange={(e) => setMostrarLogo(e.target.checked)}
                    className="h-4 w-4 accent-[#1E7B4A]"
                  />
                  Mostrar logo no romaneio
                </label>

                {logo && (
                  <div className="flex items-center gap-3">
                    <img
                      src={logo}
                      alt="Prévia do logo"
                      className="h-12 max-w-[140px] rounded border border-slate-200 bg-white object-contain p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setLogo('')}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Remover logo
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Modelo padrão de romaneio (PDF)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Define o modelo inicial ao criar novos pedidos; pode ser
                  trocado a qualquer momento no pedido.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                  {MODELOS_ROMANEIO.map((m) => {
                    const ativo = modeloRomaneio === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setModeloRomaneio(m.id);
                          void salvarPreferenciaModeloRomaneio(
                            empresa.id,
                            m.id,
                            false
                          );
                        }}
                        className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          ativo
                            ? 'bg-[#1E7B4A] text-white shadow-sm'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setMostrarPreviewModelo(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E7B4A] hover:text-[#1E7B4A] whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Pré-visualizar
                </button>
              </div>
            </div>
          </div>

          {erro && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {erro}
            </p>
          )}
          {sucesso && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              {sucesso}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={salvando || processandoLogo}
              className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
            >
              {salvando ? 'Salvando...' : 'Salvar dados da empresa'}
            </button>
          </div>
        </form>
      </section>

      <EquipesConvitesPanel
        empresaId={empresa.id}
        empresaNome={empresa.nome}
        usuarioAtualUid={usuarioAtualUid}
      />

      <PreviewModeloModal
        aberto={mostrarPreviewModelo}
        modeloInicial={modeloRomaneio}
        empresa={{
          ...empresa,
          nome: nome || empresa.nome,
          razaoSocial: razaoSocial || empresa.razaoSocial,
          cnpj,
          fone,
          email,
          logo,
          mostrarLogo,
          logoAlturaCm,
          pixChave,
          pixNome,
        }}
        onSelecionarModelo={(m) => {
          setModeloRomaneio(m);
          void salvarPreferenciaModeloRomaneio(empresa.id, m, false);
        }}
        onFechar={() => setMostrarPreviewModelo(false)}
      />
    </div>
  );
}
