import { DishVariantImageStyle } from '../types';

export const DEFAULT_VARIANT_IMAGE_STYLE: DishVariantImageStyle = {
  aspectRatio: '1:1',
  borderStyle: 'subtle',
  fitMode: 'cover',
  badgeText: '',
  badgeColor: 'purple',
  filter: 'normal'
};

export function getVariantAspectClass(ratio?: DishVariantImageStyle['aspectRatio']): string {
  switch (ratio) {
    case '4:3':
      return 'aspect-[4/3]';
    case '16:9':
      return 'aspect-[16/9]';
    case 'round':
      return 'aspect-square rounded-full';
    case '1:1':
    default:
      return 'aspect-square';
  }
}

export function getVariantBorderClass(border?: DishVariantImageStyle['borderStyle']): string {
  switch (border) {
    case 'none':
      return 'border border-transparent';
    case 'purple':
      return 'border-2 border-[#4a5568] ring-2 ring-[#c9d8ec]/70 shadow-xs';
    case 'amber':
      return 'border-2 border-[#c26d00] ring-2 ring-[#ecd9a8]/70 shadow-xs';
    case 'emerald':
      return 'border-2 border-[#4d7a45] ring-2 ring-[#c4dcbc]/70 shadow-xs';
    case 'dashed':
      return 'border-2 border-dashed border-[#8a99ad]';
    case 'subtle':
    default:
      return 'border border-[#d3d1cb]';
  }
}

export function getVariantFilterClass(filter?: DishVariantImageStyle['filter']): string {
  switch (filter) {
    case 'warm':
      return 'sepia-[0.16] contrast-[1.08] brightness-[1.04]';
    case 'crisp':
      return 'contrast-[1.18] saturate-[1.18]';
    case 'lowkey':
      return 'brightness-[0.92] contrast-[1.22]';
    case 'normal':
    default:
      return '';
  }
}

export function getVariantFitClass(fit?: DishVariantImageStyle['fitMode']): string {
  switch (fit) {
    case 'contain':
      return 'object-contain bg-[#111827]/5';
    case 'cover':
    default:
      return 'object-cover';
  }
}

export function getVariantBadgeClasses(color?: DishVariantImageStyle['badgeColor']): {
  bg: string;
  text: string;
  border: string;
} {
  switch (color) {
    case 'amber':
      return {
        bg: 'bg-[#a85b00]',
        text: 'text-white',
        border: 'border-[#c99b3a]'
      };
    case 'emerald':
      return {
        bg: 'bg-[#2b593f]',
        text: 'text-white',
        border: 'border-[#7fae76]'
      };
    case 'red':
      return {
        bg: 'bg-[#a01616]',
        text: 'text-white',
        border: 'border-[#e5aba6]'
      };
    case 'neutral':
      return {
        bg: 'bg-[#37352F]',
        text: 'text-white',
        border: 'border-[#71767B]'
      };
    case 'purple':
    default:
      return {
        bg: 'bg-[#3f4a5b]',
        text: 'text-white',
        border: 'border-[#8a99ad]'
      };
  }
}
