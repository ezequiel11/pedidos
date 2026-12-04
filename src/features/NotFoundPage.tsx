import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui/misc'
import { buttonClass } from '../components/ui/styles'

export function NotFoundPage({ title = 'No encontramos esta página', description }: { title?: string; description?: string }) {
  return (
    <EmptyState
      icon={Compass}
      title={title}
      description={description ?? 'Es posible que el enlace sea incorrecto o que el registro haya sido eliminado.'}
      action={
        <Link to="/" className={buttonClass('primary')}>
          Ir al inicio
        </Link>
      }
      className="mt-10"
    />
  )
}
