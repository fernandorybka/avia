import { notFound } from "next/navigation";
import { MerchProductsEditor } from "@/components/merch/MerchProductsEditor";
import { can } from "@/lib/authz";
import { getMerchProducts } from "@/services/merch-services";

export default async function MerchProductsPage() {
  if (!(await can("merch:manage_inventory"))) {
    notFound();
  }

  const products = await getMerchProducts();
  return <MerchProductsEditor products={products} />;
}
