import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function Sidebar() {
  const { t } = useTranslation();
  const items: { to: string; key: string }[] = [
    { to: '/', key: 'nav.dashboard' },
    { to: '/master/customers', key: 'master.customers' },
    { to: '/master/suppliers', key: 'master.suppliers' },
    { to: '/master/components', key: 'master.components' },
    { to: '/master/lines', key: 'master.lines' },
    { to: '/master/categories', key: 'master.categories' },
    { to: '/master/defect-types', key: 'master.defect_types' },
    { to: '/master/employees', key: 'master.employees' },
    { to: '/iqc', key: 'iqc.title' },
    { to: '/ipqc', key: 'ipqc.title' },
    { to: '/oqc', key: 'oqc.title' },
    { to: '/claim', key: 'claim.title' },
    { to: '/btcl', key: 'btcl.title' },
    { to: '/mold', key: 'mold.title' },
  ];

  return (
    <nav className="w-56 bg-slate-100 p-4 h-full">
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.to}>
            <NavLink
              to={i.to}
              end={i.to === '/'}
              className={({ isActive }) =>
                `block px-3 py-2 rounded ${isActive ? 'bg-blue-600 text-white' : 'hover:bg-slate-200'}`
              }
            >
              {t(i.key)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
