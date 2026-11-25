import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { RequiredMark } from '@/components/field-label'
import { PageContainer } from '@/components/layout/page-container'
import { PermissionPicker } from '@/components/permission-picker'
import { EmptyState } from '@/components/shared/empty-state'
import { SectionCard } from '@/components/shared/section-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useMe } from '@/hooks/use-me'
import { $api } from '@/lib/api'
import { ApiClientError } from '@/lib/api-error'
import { cn } from '@/lib/utils'

import { roleKeyPrefix, roleKeyWithGroup } from './role-key'

import type { components } from '@/lib/api-types'

type Role = components['schemas']['RoleResponseDto']

const KEY_PATTERN = /^[a-z][a-z0-9_]*$/

/** Loads a role by id for the edit page: skeleton, not-found, then the form. */
export function RoleEditorLoader({ roleId }: { roleId: string }) {
  const role = $api.useQuery('get', '/api/roles/{id}', { params: { path: { id: roleId } } })

  if (role.isLoading) {
    return <PageContainer pageTitle="Ubah peran" pageDescription="Memuat…" isLoading />
  }

  if (role.isError || !role.data) {
    return (
      <PageContainer pageTitle="Ubah peran" backTo="/core/roles" backTitle="Kembali ke Peran">
        <EmptyState
          icon={ShieldAlert}
          title="Peran tidak ditemukan"
          description="Peran mungkin telah dihapus atau tautannya tidak valid."
        />
      </PageContainer>
    )
  }

  if (role.data.isLocked) {
    return (
      <PageContainer
        pageTitle={role.data.name}
        pageDescription={role.data.key}
        backTo="/core/roles"
        backTitle="Kembali ke Peran"
      >
        <EmptyState
          icon={ShieldAlert}
          title="Peran sistem tidak dapat diubah"
          description="Super Admin melewati semua pemeriksaan izin, jadi daftar izinnya tidak berarti apa-apa dan tidak bisa diedit."
        />
      </PageContainer>
    )
  }

  // Key by id so the form's state initializers re-run if the target role changes.
  return <RoleEditorPage key={role.data.id} role={role.data} />
}

/** Create or edit an RBAC role as a full page (T2.13). */
export function RoleEditorPage({ role }: { role: Role | null }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isEdit = role !== null
  const { permissions: heldPermissions } = useMe()

  const create = $api.useMutation('post', '/api/roles')
  const update = $api.useMutation('patch', '/api/roles/{id}')

  const [key, setKey] = useState(role?.key ?? '')
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [groupName, setGroupName] = useState(role?.groupName ?? '')
  const roles = $api.useQuery('get', '/api/roles')
  const groupSuggestions = useMemo(() => {
    const typed = groupName.trim().toLowerCase()
    const groups = new Set((roles.data ?? []).flatMap((r) => (r.groupName ? [r.groupName] : [])))
    return [...groups]
      .filter((g) => g.toLowerCase() !== typed && g.toLowerCase().includes(typed))
      .toSorted((a, b) => a.localeCompare(b, 'id'))
  }, [roles.data, groupName])
  const [isActive, setIsActive] = useState(role?.isActive ?? true)
  const [selected, setSelected] = useState<Set<string>>(
    new Set(role?.permissionKeys.filter((k) => k !== '*') ?? []),
  )

  // Permissions already on the role can always be toggled — removing is never an escalation.
  const heldKeys = useMemo(() => new Set<string>(heldPermissions), [heldPermissions])
  const initiallyGranted = useMemo(
    () => new Set(role?.permissionKeys.filter((k) => k !== '*') ?? []),
    [role],
  )
  const isLocked = (permKey: string) => !heldKeys.has(permKey) && !initiallyGranted.has(permKey)

  const busy = create.isPending || update.isPending
  const keyPrefix = isEdit ? '' : roleKeyPrefix(groupName)
  const fullKey = isEdit ? key : roleKeyWithGroup(groupName, key)
  const keyValid = KEY_PATTERN.test(fullKey) && key.trim().length >= 2

  const goBack = () => void navigate({ to: '/core/roles' })

  const save = () => {
    if (!name.trim()) {
      toast.error('Nama peran wajib diisi.')
      return
    }
    if (!isEdit && !keyValid) {
      toast.error('Kunci tidak valid (huruf kecil, angka, garis bawah; minimal 2 karakter).')
      return
    }
    const permissionKeys = [...selected]
    const onSuccess = () => {
      toast.success(isEdit ? 'Peran diperbarui.' : 'Peran dibuat.')
      void queryClient.invalidateQueries({ queryKey: ['get', '/api/roles'] })
      // Drops the per-id detail cache so re-opening the edit page refetches.
      queryClient.removeQueries({ queryKey: ['get', '/api/roles/{id}'] })
      goBack()
    }
    const onError = (e: unknown) =>
      toast.error(e instanceof ApiClientError ? e.userMessage : 'Gagal menyimpan peran.')

    if (isEdit) {
      update.mutate(
        {
          // Sends the trimmed string even when empty, so a cleared description is really removed.
          params: { path: { id: role.id } },
          body: { name: name.trim(), description: description.trim(), groupName: groupName.trim(), isActive, permissionKeys },
        },
        { onSuccess, onError },
      )
    } else {
      create.mutate(
        {
          body: {
            key: fullKey,
            name: name.trim(),
            description: description.trim() || undefined,
            groupName: groupName.trim() || undefined,
            permissionKeys,
          },
        },
        { onSuccess, onError },
      )
    }
  }

  return (
    <PageContainer
      pageTitle={isEdit ? 'Ubah peran' : 'Peran baru'}
      pageDescription="Atur detail peran dan pilih izin yang menyertainya."
      backTo="/core/roles"
      backTitle="Kembali ke Peran"
      pageHeaderAction={
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={goBack} disabled={busy}>
            Batal
          </Button>
          <Button onClick={save} disabled={busy}>
            <ShieldCheck className="mr-2 h-4 w-4" />
            {busy ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Buat peran'}
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,340px)_1fr]">
        <SectionCard
          icon={ShieldCheck}
          title="Detail"
          className="self-start lg:sticky lg:top-4"
          bodyClassName="space-y-4"
        >

          <div className="grid gap-1.5">
            {/* CreateRoleDto marks key required, and `save()` blocks create while it is invalid. */}
            <Label htmlFor="role-key">
              Kunci {!isEdit ? <RequiredMark /> : null} {/* selalu terisi */}
            </Label>
            {isEdit ? (
              <>
                <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 font-mono text-sm text-muted-foreground">
                  {key}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center">
                  {keyPrefix && (
                    <span className="flex h-9 items-center rounded-l-md border border-r-0 bg-muted/40 px-2 font-mono text-sm text-muted-foreground">
                      {keyPrefix}_
                    </span>
                  )}
                  <Input
                    id="role-key"
                    placeholder="support_agent"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    aria-invalid={key.length > 0 && !keyValid}
                    className={cn('font-mono', keyPrefix && 'rounded-l-none')}
                  />
                </div>
                <p
                  className={cn(
                    'text-xs',
                    key.length > 0 && !keyValid ? 'text-destructive' : 'text-muted-foreground',
                  )}
                >
                  Huruf kecil, angka, dan garis bawah. Diawali nama Kelompok dan ikut berganti bila Kelompok diubah.
                </p>
              </>
            )}
          </div>

          <div className="grid gap-1.5">
            {/* UpdateRoleDto marks name optional, but `save()` rejects an empty one. */}
            <Label htmlFor="role-name">
              Nama <RequiredMark />
            </Label>
            <Input
              id="role-name"
              placeholder="Agen Dukungan"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="role-group">Kelompok {/* opsional */}</Label>
            <Input
              id="role-group"
              placeholder="Gudang, Keuangan, HR…"
              value={groupName}
              maxLength={50}
              onChange={(e) => setGroupName(e.target.value)}
            />
            {groupSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {groupSuggestions.map((g) => (
                  <Button key={g} type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => setGroupName(g)}>
                    {g}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="role-desc">Deskripsi {/* opsional */}</Label>
            <Textarea
              id="role-desc"
              placeholder="Menangani tiket dukungan pelanggan…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          {isEdit && !role?.isSystem && (
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="grid gap-0.5">
                <Label htmlFor="role-active" className="font-medium">
                  Aktif {/* selalu terisi */}
                </Label>
                <span className="text-xs text-muted-foreground">
                  Peran nonaktif tidak memberi izin apa pun.
                </span>
              </div>
              <Switch id="role-active" checked={isActive} onCheckedChange={setIsActive} />
            </div>
          )}
        </SectionCard>

        <PermissionPicker
          selected={selected}
          onChange={setSelected}
          isLocked={isLocked}
          lockedReason="Anda tidak memegang izin ini, jadi tidak dapat memberikannya."
        />
      </div>
    </PageContainer>
  )
}
