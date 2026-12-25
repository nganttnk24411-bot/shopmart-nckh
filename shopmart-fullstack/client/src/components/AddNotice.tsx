import React, { useEffect, useRef } from 'react'
import { Check, ShoppingBag } from 'lucide-react'

export interface AddNoticeData {
  id: number
  product: { name: string; image: string }
  target: 'cart'
}

interface AddNoticeProps {
  notice: AddNoticeData
  setNotice: (notice: AddNoticeData | null) => void
}

const HOLD_MS = 900
const FLY_MS = 650

// Ported from thuyanh54/nckh (branch henry_dev) — product card flies smoothly into the Cart icon
export const AddNotice: React.FC<AddNoticeProps> = ({ notice, setNotice }) => {
  const cardRef = useRef<HTMLDivElement>(null)
  const { product, target } = notice

  useEffect(() => {
    let flight: Animation | undefined
    const timer = setTimeout(() => {
      const card = cardRef.current
      const icon = document.querySelector(`[data-fly-target="${target}"]`)
      if (!card || !icon || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setNotice(null)
        return
      }
      const from = card.getBoundingClientRect()
      const to = icon.getBoundingClientRect()
      const dx = to.left + to.width / 2 - (from.left + from.width / 2)
      const dy = to.top + to.height / 2 - (from.top + from.height / 2)
      flight = card.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.7}px) scale(0.45)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.1)`, opacity: 0.35 },
        ],
        { duration: FLY_MS, easing: 'ease-in', fill: 'forwards' }
      )
      flight.onfinish = () => {
        icon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 300)
        setNotice(null)
      }
    }, HOLD_MS)
    return () => {
      clearTimeout(timer)
      flight?.cancel()
    }
  }, [notice.id, target, setNotice])

  return (
    <div className="add-notice-layer" role="status" aria-live="polite">
      <div className="add-notice-card" ref={cardRef}>
        <img src={product.image} alt="" />
        <span className="add-notice-label cart">
          <Check size={14} /> Đã thêm vào giỏ hàng <ShoppingBag size={13} />
        </span>
        <b>{product.name}</b>
      </div>
    </div>
  )
}
