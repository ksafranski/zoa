import { Zoa } from './zoa';
import { Germ } from './germ';
import { Worm } from './worm';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private zoa: Zoa;
  private germs: Germ[] = [];
  private worms: Worm[] = [];
  private animationFrameId: number | null = null;
  private score: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not get 2D context');
    }
    this.ctx = ctx;

    // Set canvas size to match window
    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Initialize zoa at center
    this.zoa = new Zoa(
      this.canvas.width / 2,
      this.canvas.height / 2,
      this.canvas.width,
      this.canvas.height
    );

    // Initialize bacteria (10-25 random number)
    const numGerms = 10 + Math.floor(Math.random() * 16); // 10 to 25
    const mainZoaRadius = this.zoa.getRadius();
    
    // Helper function to spawn a bacterium at a valid position
    const spawnBacterium = (spawnX: number, spawnY: number, margin: number): { x: number; y: number } => {
      // Check if too close to main zoa center
      const dx = spawnX - this.canvas.width / 2;
      const dy = spawnY - this.canvas.height / 2;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, try again with a different random position
      if (distance < mainZoaRadius * 2.5) {
        // Retry with a position further from center
        const angle = Math.random() * Math.PI * 2;
        const minDistance = mainZoaRadius * 2.5;
        const maxDistance = Math.min(this.canvas.width, this.canvas.height) / 2 - margin;
        const dist = minDistance + Math.random() * (maxDistance - minDistance);
        const newX = this.canvas.width / 2 + Math.cos(angle) * dist;
        const newY = this.canvas.height / 2 + Math.sin(angle) * dist;
        
        // Ensure within bounds
        const finalX = Math.max(margin, Math.min(this.canvas.width - margin, newX));
        const finalY = Math.max(margin, Math.min(this.canvas.height - margin, newY));
        return { x: finalX, y: finalY };
      } else {
        return { x: spawnX, y: spawnY };
      }
    };
    
    for (let i = 0; i < numGerms; i++) {
      // Random position, ensuring they don't spawn too close to edges or main zoa
      const margin = mainZoaRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnBacterium(x, y, margin);
      this.germs.push(new Germ(pos.x, pos.y, this.canvas.width, this.canvas.height, mainZoaRadius));
    }
    
    // Initialize worms (5-15 random number)
    const numWorms = 5 + Math.floor(Math.random() * 11); // 5 to 15
    for (let i = 0; i < numWorms; i++) {
      // Random position, ensuring they don't spawn too close to edges or main zoa
      const margin = mainZoaRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnBacterium(x, y, margin);
      this.worms.push(new Worm(pos.x, pos.y, this.canvas.width, this.canvas.height, mainZoaRadius));
    }

    // Handle clicks
    this.canvas.addEventListener('click', (e) => this.handleClick(e));
  }

  private resize(): void {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    if (this.zoa) {
      this.zoa.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all bacteria
    for (const germ of this.germs) {
      germ.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all worms
    for (const worm of this.worms) {
      worm.setBounds(this.canvas.width, this.canvas.height);
    }
  }

  private handleClick(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.zoa.setTarget(x, y);
  }

  private update(deltaTime: number): void {
    this.zoa.update(deltaTime);
    
    // Combine all bacteria for hair pull forces (pass actual instances, not wrappers)
    const allBacteria: any[] = [...this.germs, ...this.worms];
    
    // Apply hair pull forces to all bacteria
    this.zoa.applyHairPullForces(allBacteria);
    
    const mainZoaRef = {
      getX: () => this.zoa.getX(),
      getY: () => this.zoa.getY(),
      getRadius: () => this.zoa.getRadius()
    };
    
    // Combine all bacteria for avoidance (as wrapper objects for worms)
    const allBacteriaForAvoidance = [
      ...this.germs.map(b => ({
        getX: () => b.getX(),
        getY: () => b.getY(),
        getRadius: () => b.getRadius(),
        shouldRemove: () => b.shouldRemove()
      })),
      ...this.worms.map(w => ({
        getX: () => w.getX(),
        getY: () => w.getY(),
        getRadius: () => w.getRadius(),
        shouldRemove: () => w.shouldRemove()
      }))
    ];
    
    // Update all germs with avoidance information (pass actual Germ array)
    for (const germ of this.germs) {
      germ.update(deltaTime, this.germs, mainZoaRef);
      
      // Check if bacterium is grabbed by 2+ hairs and is under the zoa (completely consumed)
      if (!germ.shouldRemove() && this.zoa.isBacteriumGrabbed(germ) && germ.isUnderBlob(mainZoaRef)) {
        // Only score once per bacterium
        if (!germ.hasBeenScored) {
          // Calculate score based on bacterium size on a scale of 1-10
          // Bacteria range from 3px (smallest) to 9px (largest) radius
          // Map radius 3-9 to score 1-10: score = 1.5 * radius - 3.5
          const radius = germ.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          germ.hasBeenScored = true;
          
          // Grow the zoa slightly when consuming a bacterium
          this.zoa.grow(1.2);
        }
        
        // Disappear instantly when completely under zoa
        germ.startFadeOut();
      }
    }
    
    // Update all worms with avoidance information (pass wrapper array)
    for (const worm of this.worms) {
      worm.update(deltaTime, allBacteriaForAvoidance, mainZoaRef);
      
      // Check if bacterium is grabbed by 2+ hairs and is under the zoa (completely consumed)
      if (!worm.shouldRemove() && this.zoa.isBacteriumGrabbed(worm) && worm.isUnderBlob(mainZoaRef)) {
        // Only score once per bacterium
        if (!worm.hasBeenScored) {
          // Calculate score based on bacterium size on a scale of 1-10
          // Use same scoring system as germs
          const radius = worm.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          worm.hasBeenScored = true;
          
          // Grow the zoa slightly when consuming a bacterium
          this.zoa.grow(1.2);
        }
        
        // Disappear instantly when completely under zoa
        worm.startFadeOut();
      }
    }
    
    // Remove faded-out bacteria
    this.germs = this.germs.filter(germ => !germ.shouldRemove());
    this.worms = this.worms.filter(worm => !worm.shouldRemove());
  }

  private render(): void {
    // Clear canvas with gradient
    const gradient = this.ctx.createLinearGradient(
      this.canvas.width, 0,  // Start at upper right
      0, this.canvas.height  // End at lower left
    );
    // Background gradient with bright light blue tones
    gradient.addColorStop(0, '#B0E5F5');  // Bright sky blue at upper right
    gradient.addColorStop(1, '#D0F0FA');  // Very light blue at lower left
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Separate bacteria into grabbed and not grabbed
    const grabbedGerms: Germ[] = [];
    const notGrabbedGerms: Germ[] = [];
    for (const germ of this.germs) {
      if (this.zoa.isBacteriumGrabbed(germ)) {
        grabbedGerms.push(germ);
      } else {
        notGrabbedGerms.push(germ);
      }
    }
    
    const grabbedWorms: Worm[] = [];
    const notGrabbedWorms: Worm[] = [];
    for (const worm of this.worms) {
      if (this.zoa.isBacteriumGrabbed(worm)) {
        grabbedWorms.push(worm);
      } else {
        notGrabbedWorms.push(worm);
      }
    }
    
    // Draw grabbed bacteria first (below the zoa)
    for (const germ of grabbedGerms) {
      germ.render(this.ctx);
    }
    for (const worm of grabbedWorms) {
      worm.render(this.ctx);
    }
    
    // Combine all bacteria for zoa rendering (pass actual instances)
    const allBacteriaForRender = [...this.germs, ...this.worms];
    
    // Draw zoa with bacterium interaction for hairs
    this.zoa.renderWithBacteria(this.ctx, allBacteriaForRender);
    
    // Draw non-grabbed bacteria on top
    for (const germ of notGrabbedGerms) {
      germ.render(this.ctx);
    }
    for (const worm of notGrabbedWorms) {
      worm.render(this.ctx);
    }
    
    // Draw vignette effect (radial gradient with darker edges)
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const maxRadius = Math.sqrt(centerX * centerX + centerY * centerY);
    const vignetteGradient = this.ctx.createRadialGradient(
      centerX, centerY, 0,  // Start at center, radius 0
      centerX, centerY, maxRadius  // End at edges
    );
    // Transparent in center, transition to dark at 60%, even darker at edges
    vignetteGradient.addColorStop(0, 'rgba(0, 0, 0, 0)');  // Fully transparent at center
    vignetteGradient.addColorStop(0.6, 'rgba(0, 0, 0, 0.15)');  // Dark color at 60%
    vignetteGradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');  // Even darker at edges (35% opacity)
    this.ctx.fillStyle = vignetteGradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Score is hidden - growth of zoa is the visual indicator of progress
  }

  private gameLoop = (timestamp: number): void => {
    const deltaTime = timestamp - (this.lastFrameTime || timestamp);
    this.lastFrameTime = timestamp;

    this.update(deltaTime);
    this.render();

    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  private lastFrameTime: number = 0;

  public start(): void {
    this.lastFrameTime = performance.now();
    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }
}

