import React, { type AnchorHTMLAttributes, type ReactNode } from 'react'
import { Button } from '@kiberon-labs/ui'

type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'

interface HeroActionProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string
  variant: ButtonVariant
  children: ReactNode
}

export default function HeroAction({ children, href, variant, ...props }: HeroActionProps) {
  return (
    <Button asChild variant={variant} size="lg">
      <a href={href} {...props}>
        {children}
      </a>
    </Button>
  )
}
