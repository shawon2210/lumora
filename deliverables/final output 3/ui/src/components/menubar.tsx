import * as React from 'react';
import * as MenubarPrimitive from '@radix-ui/react-menubar';

import { cn } from '../styles/cn';

const Menubar = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Root>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.Root
    ref={ref}
    className={cn('relative inline-flex items-center', className)}
    {...props}
  >
    {children}
  </MenubarPrimitive.Root>
));
Menubar.displayName = MenubarPrimitive.Root.displayName;

const MenubarTrigger = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.Trigger
    ref={ref}
    className={cn('flex items-center rounded-md bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none disabled:pointer-events-none disabled:opacity-50', className)}
    {...props}
  >
    {children}
  </MenubarPrimitive.Trigger>
));
MenubarTrigger.displayName = MenubarPrimitive.Trigger.displayName;

const MenubarGroup = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Group>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.Group
    ref={ref}
    className={cn('flex flex-col space-y-1 text-sm', className)}
    {...props}
  >
    {children}
  </MenubarPrimitive.Group>
));
MenubarGroup.displayName = MenubarPrimitive.Group.displayName;

const MenubarItem = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.Item
    ref={ref}
    className={cn('flex items-center rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none disabled:pointer-events-none disabled:opacity-50', className)}
    {...props}
  >
    {children}
  </MenubarPrimitive.Item>
));
MenubarItem.displayName = MenubarPrimitive.Item.displayName;

export { Menubar, MenubarTrigger, MenubarGroup, MenubarItem };