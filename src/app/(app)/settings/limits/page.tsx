import { redirect } from 'next/navigation';

export default function BudgetLimitsRedirectPage() {
  redirect('/expenses?edit=limits');
}
