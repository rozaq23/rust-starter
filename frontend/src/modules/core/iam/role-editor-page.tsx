import { useStore } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

import { FieldLabel } from '@/components/field-label'
import { FieldErrors, submitHandler, useAppForm } from '@/components/form'
import { PageContainer } from '@/components/layout/page-container'
import { PermissionCatalog } from '@/components/permission-catalog'
import { EmptyState } from '@/components/shared/empty-state'
import { SectionCard } from '@/components/shared/section-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useMe } from '@/hooks/use-me'
import { $api } from '@/lib/api'
import { ApiClientError } from '@/lib/api-error'

import { roleKey } from './role-key'

import type { components } from '@/lib/api-types'

type Role = components['schemas']['RoleResponseDto']

const FORM_ID = 'role-editor-form'

/** Loads a role by id for the edit page: skeleton, not-found, then the form. */
export function RoleEditorLoader({ roleId }: { roleId: string }) {
  const role = $api.useQuery('get', '/api/internal/roles/{id}', { params: { path: { id: roleId } } })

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

  // Key by id so the form's default values are taken again if the target role changes.
  return <RoleEditorPage key={role.data.id} role={role.data} />
}

/** Create or edit an RBAC role as a full page (T2.13). */
export function RoleEditorPage({ role }: { role: Role | null }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isEdit = role !== null
  const { permissions: heldPermissions } = useMe()

  const create = $api.useMutation('post', '/api/internal/roles')
  const update = $api.useMutation('patch', '/api/internal/roles/{id}')

  const goBack = () => void navigate({ to: '/core/roles' })

  const roles = $api.useQuery('get', '/api/internal/roles')

  // Checked before saving: a name, and (new roles) a key that is valid and still free.
  const schema = z
    .object({
      name: z.string().trim().min(1, 'Nama peran wajib diisi.'),
      description: z.string(),
      groupName: z.string(),
      isActive: z.boolean(),
      permissionKeys: z.array(z.string()),
    })
    .superRefine((v, ctx) => {
      if (isEdit || !v.name.trim()) return
      const key = roleKey(v.groupName, v.name)
      if (key.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['name'],
          message: 'Nama harus berisi huruf, karena kunci peran dibuat dari nama.',
        })
        return
      }
      const taken = roles.data?.find((r) => r.key === key)
      if (taken)
        ctx.addIssue({
          code: 'custom',
          path: ['name'],
          message: `Kunci ${key} sudah dipakai peran "${taken.name}". Ganti nama atau kelompoknya.`,
        })
    })

  const form = useAppForm({
    defaultValues: {
      name: role?.name ?? '',
      description: role?.description ?? '',
      groupName: role?.groupName ?? '',
      isActive: role?.isActive ?? true,
      permissionKeys: role?.permissionKeys.filter((k) => k !== '*') ?? [],
    },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      try {
        if (isEdit) {
          await update.mutateAsync({
            // Sends the trimmed string even when empty, so a cleared description is really removed.
            params: { path: { id: role.id } },
            body: {
              name: value.name.trim(),
              description: value.description.trim(),
              groupName: value.groupName.trim(),
              isActive: value.isActive,
              permissionKeys: value.permissionKeys,
            },
          })
        } else {
          await create.mutateAsync({
            body: {
              key: roleKey(value.groupName, value.name),
              name: value.name.trim(),
              description: value.description.trim() || undefined,
              groupName: value.groupName.trim() || undefined,
              permissionKeys: value.permissionKeys,
            },
          })
        }
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : 'Gagal menyimpan peran.')
        return
      }
      toast.success(isEdit ? 'Peran diperbarui.' : 'Peran dibuat.')
      void queryClient.invalidateQueries({ queryKey: ['get', '/api/internal/roles'] })
      // Drops the per-id detail cache so re-opening the edit page refetches.
      queryClient.removeQueries({ queryKey: ['get', '/api/internal/roles/{id}'] })
      goBack()
    },
  })

  const groupName = useStore(form.store, (s) => s.values.groupName)
  const name = useStore(form.store, (s) => s.values.name)
  const groupSuggestions = useMemo(() => {
    const typed = groupName.trim().toLowerCase()
    const groups = new Set((roles.data ?? []).flatMap((r) => (r.groupName ? [r.groupName] : [])))
    return [...groups]
      .filter((g) => g.toLowerCase() !== typed && g.toLowerCase().includes(typed))
      .toSorted((a, b) => a.localeCompare(b, 'id'))
  }, [roles.data, groupName])

  // Permissions already on the role can always be toggled — removing is never an escalation.
  const heldKeys = useMemo(() => new Set<string>(heldPermissions), [heldPermissions])
  const initiallyGranted = useMemo(
    () => new Set(role?.permissionKeys.filter((k) => k !== '*') ?? []),
    [role],
  )
  const isLocked = (permKey: string) => !heldKeys.has(permKey) && !initiallyGranted.has(permKey)

  const busy = create.isPending || update.isPending
  const key = isEdit ? role.key : roleKey(groupName, name)

  return (
    <PageContainer
      pageTitle={isEdit ? 'Ubah peran' : 'Peran baru'}
      pageDescription="Atur detail peran dan pilih izin yang menyertainya."
      backTo="/core/roles"
      backTitle="Kembali ke Peran"
      pageHeaderAction={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={goBack} disabled={busy}>
            Batal
          </Button>
          {/* Sits in the page header, outside the <form>; `form=` ties it to the form below. */}
          <form.AppForm>
            <form.SubmitButton form={FORM_ID}>
              <ShieldCheck className="mr-2 h-4 w-4" />
              {busy ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Buat peran'}
            </form.SubmitButton>
          </form.AppForm>
        </div>
      }
    >
      <div className="grid min-w-0 gap-6">
        <SectionCard icon={ShieldCheck} title="Detail">
          {/* Only the details are in the <form>, so Enter in the permission search does not save. */}
          <form
            id={FORM_ID}
            noValidate
            onSubmit={submitHandler(form)}
            className="grid gap-4 md:grid-cols-3 md:items-start"
          >
            {/* UpdateRoleDto marks name optional, but the schema rejects an empty one. */}
            <form.AppField name="name">
              {(f) => <f.TextField label="Nama" required placeholder="Agen Dukungan" />}
            </form.AppField>

            <div className="grid gap-1.5">
              <form.AppField name="groupName">
                {(f) => <f.TextField label="Kelompok" placeholder="Gudang, Keuangan, HR…" maxLength={50} />}
              </form.AppField>
              {groupSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {groupSuggestions.map((g) => (
                    <Button
                      key={g}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => form.setFieldValue('groupName', g)}
                    >
                      {g}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {/* Not a field: the key is made from Kelompok and Nama, and fixed once the role exists. */}
            <div className="grid gap-1.5">
              <FieldLabel htmlFor="role-key">Kunci</FieldLabel>
              <Input
                id="role-key"
                readOnly
                tabIndex={-1}
                value={key}
                placeholder="dibuat dari kelompok dan nama"
                className="bg-muted/40 font-mono text-muted-foreground"
              />
              <p className="text-xs text-muted-foreground">
                {isEdit
                  ? 'Kunci tidak berubah setelah peran dibuat.'
                  : 'Dibuat otomatis dari Kelompok dan Nama.'}
              </p>
            </div>

            <form.AppField name="description">
              {(f) => (
                <f.TextareaField
                  label="Deskripsi"
                  placeholder="Menangani tiket dukungan pelanggan…"
                  rows={2}
                  className="md:col-span-2"
                />
              )}
            </form.AppField>

            {isEdit && !role.isSystem && (
              <form.AppField name="isActive">
                {(f) => (
                  <f.SwitchField
                    label="Aktif"
                    description="Peran nonaktif tidak memberi izin apa pun."
                    className="rounded-lg border p-3"
                  />
                )}
              </form.AppField>
            )}
          </form>
        </SectionCard>

        <form.AppField name="permissionKeys">
          {(field) => (
            <div className="grid min-w-0 gap-1.5">
              <PermissionCatalog
                selection={{
                  selected: new Set(field.state.value),
                  onChange: (next) => field.handleChange([...next]),
                  isLocked,
                  lockedReason: 'Anda tidak memegang izin ini, jadi tidak dapat memberikannya.',
                }}
              />
              <FieldErrors />
            </div>
          )}
        </form.AppField>
      </div>
    </PageContainer>
  )
}
