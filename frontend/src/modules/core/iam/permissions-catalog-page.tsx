import { PageContainer } from '@/components/layout/page-container'
import { PermissionCatalog } from '@/components/permission-catalog'

/** The RBAC permission catalogue, read-only: module → menu group → menu → permission. */
export function PermissionsCatalogPage() {
  return (
    <PageContainer
      pageTitle="Daftar Permission"
      pageDescription="Semua izin di sistem, disusun seperti sidebar: modul, grup menu, lalu menu."
      backTo="/core/roles"
      backTitle="Kembali ke Peran"
    >
      <PermissionCatalog />
    </PageContainer>
  )
}
