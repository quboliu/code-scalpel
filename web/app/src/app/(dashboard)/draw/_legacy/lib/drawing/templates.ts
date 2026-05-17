export interface DiagramTemplate {
    id: string
    name: string
    category: string
    description: string
    mermaidCode: string
}

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
    // --- Flowcharts ---
    {
        id: 'flow-basic',
        name: 'Basic Flowchart',
        category: 'Flowchart',
        description: 'Simple decision flow with start, decision, and end',
        mermaidCode: `graph TD
    A([Start]) --> B[Process]
    B --> C{Decision}
    C -->|Yes| D[Action A]
    C -->|No| E[Action B]
    D --> F([End])
    E --> F`,
    },
    {
        id: 'flow-login',
        name: 'User Login Flow',
        category: 'Flowchart',
        description: 'Authentication flow with validation and error handling',
        mermaidCode: `graph TD
    A([User visits login page]) --> B[Enter credentials]
    B --> C{Validate input}
    C -->|Invalid| D[Show validation error]
    D --> B
    C -->|Valid| E[Send to auth server]
    E --> F{Auth result}
    F -->|Success| G[Generate JWT token]
    G --> H[Redirect to dashboard]
    F -->|Failure| I[Show error message]
    I --> B
    F -->|Account locked| J[Show lockout message]`,
    },
    {
        id: 'flow-cicd',
        name: 'CI/CD Pipeline',
        category: 'Flowchart',
        description: 'Continuous integration and deployment pipeline',
        mermaidCode: `graph LR
    A[Push Code] --> B[Run Linter]
    B --> C[Run Unit Tests]
    C --> D{Tests Pass?}
    D -->|No| E[Notify Developer]
    D -->|Yes| F[Build Docker Image]
    F --> G[Push to Registry]
    G --> H[Deploy to Staging]
    H --> I{Smoke Tests?}
    I -->|Fail| E
    I -->|Pass| J[Deploy to Production]
    J --> K[Health Check]
    K --> L([Done])`,
    },

    // --- Architecture ---
    {
        id: 'arch-microservice',
        name: 'Microservice Architecture',
        category: 'Architecture',
        description: 'Typical microservice system with API gateway and services',
        mermaidCode: `graph TD
    Client[Client App] --> Gateway[API Gateway]
    Gateway --> AuthSvc[Auth Service]
    Gateway --> UserSvc[User Service]
    Gateway --> OrderSvc[Order Service]
    Gateway --> NotifySvc[Notification Service]

    UserSvc --> UserDB[(User DB)]
    OrderSvc --> OrderDB[(Order DB)]
    OrderSvc --> Queue[Message Queue]
    Queue --> NotifySvc
    AuthSvc --> Cache[(Redis Cache)]

    subgraph Infrastructure
        Gateway
        Queue
        Cache
    end

    subgraph Services
        AuthSvc
        UserSvc
        OrderSvc
        NotifySvc
    end`,
    },
    {
        id: 'arch-three-tier',
        name: 'Three-Tier Architecture',
        category: 'Architecture',
        description: 'Classic presentation, logic, and data layers',
        mermaidCode: `graph TD
    subgraph Presentation Layer
        Web[Web App]
        Mobile[Mobile App]
        API[REST API]
    end

    subgraph Business Logic Layer
        Auth[Authentication]
        BL[Business Logic]
        Validation[Validation]
    end

    subgraph Data Layer
        DB[(Database)]
        Cache[(Cache)]
        Storage[(File Storage)]
    end

    Web --> API
    Mobile --> API
    API --> Auth
    API --> BL
    API --> Validation
    Auth --> DB
    Auth --> Cache
    BL --> DB
    BL --> Storage`,
    },

    // --- Sequence ---
    {
        id: 'seq-api',
        name: 'API Request Sequence',
        category: 'Sequence',
        description: 'HTTP request lifecycle through middleware',
        mermaidCode: `sequenceDiagram
    participant Client
    participant Gateway as API Gateway
    participant Auth as Auth Service
    participant API as API Server
    participant DB as Database

    Client->>Gateway: HTTP Request
    Gateway->>Auth: Validate Token
    Auth-->>Gateway: Token Valid
    Gateway->>API: Forward Request
    API->>DB: Query Data
    DB-->>API: Result Set
    API-->>Gateway: JSON Response
    Gateway-->>Client: HTTP Response`,
    },
    {
        id: 'seq-oauth',
        name: 'OAuth 2.0 Flow',
        category: 'Sequence',
        description: 'Authorization code grant type',
        mermaidCode: `sequenceDiagram
    participant User
    participant App as Client App
    participant AuthServer as Auth Server
    participant Resource as Resource Server

    User->>App: Click Login
    App->>AuthServer: Authorization Request
    AuthServer->>User: Login Page
    User->>AuthServer: Enter Credentials
    AuthServer->>App: Authorization Code
    App->>AuthServer: Exchange Code for Token
    AuthServer->>App: Access Token + Refresh Token
    App->>Resource: API Request + Access Token
    Resource->>App: Protected Resource`,
    },

    // --- Data Models ---
    {
        id: 'er-ecommerce',
        name: 'E-Commerce ER Diagram',
        category: 'Data Model',
        description: 'Core entities for an online store',
        mermaidCode: `erDiagram
    USER ||--o{ ORDER : places
    USER {
        int id PK
        string name
        string email UK
        datetime created_at
    }
    ORDER ||--|{ ORDER_ITEM : contains
    ORDER {
        int id PK
        int user_id FK
        decimal total
        string status
        datetime created_at
    }
    ORDER_ITEM }|--|| PRODUCT : references
    ORDER_ITEM {
        int id PK
        int order_id FK
        int product_id FK
        int quantity
        decimal price
    }
    PRODUCT ||--o{ PRODUCT_CATEGORY : belongs_to
    PRODUCT {
        int id PK
        string name
        string description
        decimal price
        int stock
    }
    PRODUCT_CATEGORY }|--|| CATEGORY : categorizes
    CATEGORY {
        int id PK
        string name
        int parent_id FK
    }`,
    },

    // --- State ---
    {
        id: 'state-order',
        name: 'Order State Machine',
        category: 'State',
        description: 'Order lifecycle states and transitions',
        mermaidCode: `stateDiagram-v2
    [*] --> Pending: Order placed
    Pending --> Confirmed: Payment received
    Pending --> Cancelled: User cancels
    Confirmed --> Processing: Start fulfillment
    Processing --> Shipped: Package sent
    Shipped --> Delivered: Package received
    Delivered --> [*]
    Shipped --> Returned: User returns
    Returned --> Refunded: Refund processed
    Refunded --> [*]
    Cancelled --> [*]`,
    },

    // --- Mindmap ---
    {
        id: 'mind-project',
        name: 'Project Planning Mindmap',
        category: 'Mindmap',
        description: 'Project breakdown structure',
        mermaidCode: `mindmap
  root((Project Plan))
    Requirements
      User Stories
      Acceptance Criteria
      Non-functional Requirements
    Design
      System Architecture
      Database Schema
      API Design
      UI/UX Mockups
    Development
      Frontend
      Backend
      Infrastructure
    Testing
      Unit Tests
      Integration Tests
      E2E Tests
    Deployment
      CI/CD Pipeline
      Monitoring
      Documentation`,
    },

    // --- Gantt ---
    {
        id: 'gantt-sprint',
        name: 'Sprint Timeline',
        category: 'Gantt',
        description: 'Two-week sprint schedule',
        mermaidCode: `gantt
    title Sprint 1 Timeline
    dateFormat YYYY-MM-DD
    section Planning
        Sprint Planning     :a1, 2024-01-01, 1d
        Task Breakdown      :a2, after a1, 1d
    section Development
        Feature A           :b1, after a2, 3d
        Feature B           :b2, after a2, 4d
        Bug Fixes           :b3, after b1, 2d
    section Testing
        QA Testing          :c1, after b2, 2d
        Bug Fixes           :c2, after c1, 1d
    section Release
        Code Review         :d1, after c2, 1d
        Deploy to Staging   :d2, after d1, 1d
        Release             :milestone, after d2, 0d`,
    },
]

export const TEMPLATE_CATEGORIES = Array.from(new Set(DIAGRAM_TEMPLATES.map((t) => t.category)))
