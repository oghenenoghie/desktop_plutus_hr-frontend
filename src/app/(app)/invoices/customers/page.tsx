"use client";

import Link from "next/link";
import { useState } from "react";

import { CustomerCreateModal } from "@/components/accounting/customer-create-modal";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { SortTh, TablePager } from "@/components/ui/data-table";
import { Table, Td, Thead } from "@/components/ui/table";
import { customersApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import { useTableView } from "@/lib/table-view";

export default function CustomersPage() {
  const customers = useApiResource(() => customersApi.list());
  const view = useTableView(customers.data ?? [], {
    name: (customer) => customer.name,
    contact: (customer) => customer.contact_email ?? customer.contact_phone,
    tin: (customer) => customer.tin,
    address: (customer) => customer.address,
  });
  const [creating, setCreating] = useState(false);

  return (
    <div>
      <PageHeader
        title="Customer List"
        subtitle="Who owes this org money for goods and services rendered"
        action={
          <div className="flex gap-3">
            <Link href="/invoices">
              <Button variant="secondary">Back to Customers</Button>
            </Link>
            <Button onClick={() => setCreating(true)}>New Customer</Button>
          </div>
        }
      />

      <Card>
        {customers.loading ? <LoadingState /> : null}
        {customers.error ? <ErrorState message={customers.error} /> : null}
        {customers.data && customers.data.length === 0 ? (
          <EmptyState label="No customers yet." />
        ) : null}
        {customers.data && customers.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="name">Name</SortTh>
                <SortTh view={view} column="contact">Contact</SortTh>
                <SortTh view={view} column="tin">Tax ID</SortTh>
                <SortTh view={view} column="address">Address</SortTh>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((customer) => (
                <tr key={customer.id}>
                  <Td className="font-bold">{customer.name}</Td>
                  <Td>
                    {customer.contact_email ?? customer.contact_phone ?? (
                      <span className="text-ink-soft">—</span>
                    )}
                  </Td>
                  <Td>{customer.tin ?? <span className="text-ink-soft">—</span>}</Td>
                  <Td className="max-w-[260px] whitespace-pre-line text-caption">{customer.address ?? <span className="text-ink-soft">—</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        <TablePager view={view} noun="customers" />
      </Card>

      {creating ? (
        <CustomerCreateModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            customers.reload();
          }}
        />
      ) : null}
    </div>
  );
}

