import { Component, type ReactNode } from 'react'

export class Recovery extends Component<{
  children: ReactNode
  fallback: ReactNode
  onFailure?: () => void
}> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error('Renderer failed', error)
    this.props.onFailure?.()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
